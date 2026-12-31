import { useField, useFormActions } from "@/hooks";
import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { useClassNames } from "@/hooks/useClassNames";
import {
  FileMetadata,
  FileStorageFormatType,
  FileValue,
  InputFileType,
} from "@/types";
import { isAllowedUrl, warnOnce } from "@/utils";
import React, { useEffect, useMemo, useRef } from "react";
import { iconOf } from "../iconOf";
import "./InputFileStyle.css";

const isFile = (value: unknown): value is File => value instanceof File;
const isFileMetadata = (value: unknown): value is FileMetadata =>
  !!value && typeof value === "object" && "name" in value;

// The value as a list, whether it holds one file or several.
const toList = (value: any): FileValue[] => {
  if (Array.isArray(value)) return value;
  if (typeof FileList !== "undefined" && value instanceof FileList)
    return Array.from(value);
  const isEmptyObject =
    !!value &&
    Object.getPrototypeOf(value) === Object.prototype &&
    !Object.keys(value).length;
  return !value || isEmptyObject ? [] : [value];
};

const toFileList = (files: File[]) => {
  if (typeof DataTransfer === "undefined") return files;
  const transfer = new DataTransfer();
  files.forEach((file) => transfer.items.add(file));
  return transfer.files;
};

const read = (file: File, as: "readAsDataURL" | "readAsArrayBuffer") =>
  new Promise<string | ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result!);
    reader.onerror = () =>
      reject(reader.error ?? new Error(`${file.name} can't be read`));
    reader[as](file);
  });

const convert = async (
  file: File,
  storageFormat: FileStorageFormatType
): Promise<FileValue> => {
  switch (storageFormat) {
    case "base64":
      return read(file, "readAsDataURL");
    case "arrayBuffer":
      return read(file, "readAsArrayBuffer");
    case "blobUrl":
      return URL.createObjectURL(file);
    case "metadata":
      return {
        name: file.name,
        type: file.type,
        size: file.size,
        lastModified: file.lastModified,
      };
    default: // also remoteUrl: the library uploads nothing
      return file;
  }
};

const FilePreviewRenderer: React.FC<{
  file: FileValue;
  position: number;
  storageFormat: FileStorageFormatType;
  onRemove?: () => void;
  field: InputFileType;
  sites?: string[];
}> = ({ file, position, storageFormat, onRemove, field, sites }) => {
  const cn = useClassNames(field);
  const name = isFile(file) || isFileMetadata(file) ? file.name : undefined;

  const renderContent = () => {
    if (name !== undefined) return <span>{name}</span>;
    if (typeof file !== "string") return null;
    // Another field with the same id can store any text here, also one that a
    // server sent, and an address would take it to its site.
    const isShown =
      (storageFormat === "blobUrl" || storageFormat === "base64") &&
      (/^(blob|data):/i.test(file) || isAllowedUrl(file, sites));
    return isShown ? (
      <img src={file} alt="File preview" />
    ) : (
      <span>{file}</span>
    );
  };

  return (
    <div className={cn("filePreview", "file-preview")}>
      {renderContent()}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className={cn("fileRemove", "remove-file")}
          aria-label={`Remove ${name || `file ${position}`}`}
        >
          {iconOf(field, "remove", "Remove")}
        </button>
      )}
    </div>
  );
};

const InputFileField: React.FC<InputFileType> = (props) => {
  const {
    eventHandlers,
    fieldParams,
    fieldValue,
    fieldErrors,
    isTouched,
    setValue,
    observer,
  } = useField(props);
  const { setTouched, setBlurred } = useFormActions();
  const { unstyled } = useFormTheme();
  const cn = useClassNames(props);

  const { fieldId, events, multiple } = props;
  const storageFormat: FileStorageFormatType = props.storageFormat || "file";
  const { htmlHandlers, customHandlers } = eventHandlers;
  const files = toList(fieldValue);

  useEffect(() => {
    if (storageFormat === "remoteUrl")
      warnOnce(
        `the file field "${fieldId}" uploads nothing, so "remoteUrl" stores the chosen file. Upload it in onSubmit or onUpload.`
      );
  }, [storageFormat, fieldId]);

  // The browser reports no change when the same files are chosen again, so the
  // input is emptied when one is removed or the form is reset.
  const input = useRef<HTMLInputElement | null>(null);
  const isEmpty = !files.length;
  const emptyInput = () => {
    if (input.current) input.current.value = "";
  };
  useEffect(() => {
    if (isEmpty) emptyInput();
  }, [isEmpty]);

  const store = (value: any) => {
    setValue(fieldId, value);
    customHandlers.onValueChange(value);
  };

  const lastChoice = useRef({});
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const { files: chosen } = e.target;
    if (!chosen?.length) return;
    input.current = e.target;
    const choice = (lastChoice.current = {});

    const converted = await Promise.all(
      Array.from(chosen, async (file) => {
        try {
          return await convert(file, storageFormat);
        } catch (error) {
          if (props.onError) props.onError(error as Error, file);
          else console.error(error);
          return null;
        }
      })
    );
    // Other files were chosen while these were read.
    if (choice !== lastChoice.current) return;
    const stored = converted.filter((file) => file !== null);
    if (!stored.length) return;

    // Picking files completes the interaction, so validate right away
    // instead of waiting for a blur (maxSizeMB, minFiles, fileTypes).
    setTouched(fieldId, true);
    setBlurred(fieldId, true);
    store(
      storageFormat === "fileList"
        ? chosen
        : multiple || stored.length > 1
          ? stored
          : stored[0]
    );
    // Not customHandlers.onUpload, which stores the files as well.
    const uploadEvent = events?.onCustomUpload as InputFileType["onUpload"];
    uploadEvent?.(stored, fieldId);
    props.onUpload?.(stored, fieldId);
  };

  const handleRemoveFile = (index: number) => {
    const removed = files[index];
    if (storageFormat === "blobUrl" && typeof removed === "string")
      URL.revokeObjectURL(removed);

    const rest = files.filter((_, i) => i !== index);
    emptyInput();
    store(
      Array.isArray(fieldValue)
        ? rest
        : rest.length
          ? toFileList(rest as File[])
          : null
    );
    customHandlers.onRemove?.(removed as File | string, fieldId);
    props.onRemove?.(removed, fieldId);
  };

  const acceptedFileTypes = useMemo(
    () => (Array.isArray(props.accept) ? props.accept.join(",") : props.accept),
    [props.accept]
  );

  const uploadIcon = iconOf(props, "upload");

  return (
    <div className={unstyled ? undefined : "file-input-container"}>
      {uploadIcon && (
        <span
          className={cn("uploadIcon", "file-upload-icon")}
          aria-hidden="true"
        >
          {uploadIcon}
        </span>
      )}
      <Control
        control="input"
        field={props}
        hasError={!!fieldErrors}
        {...fieldParams}
        {...htmlHandlers}
        type="file"
        onChange={handleFileChange}
        accept={acceptedFileTypes}
        multiple={multiple}
        data-touched={isTouched}
      />
      {props.preview !== false && (
        <div className={unstyled ? undefined : "file-previews"}>
          {files.map((file, index) => (
            <FilePreviewRenderer
              key={index}
              field={props}
              file={file}
              position={index + 1}
              storageFormat={storageFormat}
              // Any site, if a provider without ours has no such list.
              sites={observer?.form?.latest.current.access.sites}
              onRemove={
                props.disabled === true
                  ? undefined
                  : () => handleRemoveFile(index)
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default React.memo(InputFileField);
