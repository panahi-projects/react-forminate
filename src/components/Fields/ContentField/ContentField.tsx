import { useField } from "@/hooks";
import { ContentFieldType } from "@/types";
import { asNode, isAllowedUrl, warnOnce } from "@/utils";
import { safeElement } from "../safeElement";

/** Why the browser must not load the image, if it must not. */
const problemWith = (src: unknown, sites?: string[]): string | undefined => {
  try {
    const { protocol, href } = new URL(src as string, document.baseURI);
    if (typeof src === "string") {
      // These load nothing from anywhere.
      if (/^(data:image\/|blob:)/i.test(href)) return;
      // The page's own one, too: an app on a phone can have another.
      if (["http:", "https:", location.protocol].includes(protocol))
        return isAllowedUrl(src, sites)
          ? undefined
          : "its site is not in allowedOrigins or allowedEndpoints";
    }
  } catch {
    // no address at all
  }
  return "it needs an address with http or https, a relative one or a data:image/ one";
};

const ContentField: React.FC<ContentFieldType> = (props) => {
  const { processedProps, observer } = useField(props);
  const { as, className, src } = processedProps;
  const content = asNode(processedProps.content);
  const style = { ...processedProps.styles, ...processedProps.style };

  let image;
  if (src) {
    const problem = problemWith(
      src,
      observer?.form?.latest.current.access.sites
    );
    if (problem)
      warnOnce(
        `the image of the field "${props.fieldId}" is not shown: ${problem}.`
      );
    else
      image = {
        src,
        alt: asNode(processedProps.alt),
        width: asNode(processedProps.width),
        height: asNode(processedProps.height),
      };
  }
  // On its own it is the element that the styles are for.
  if (image && content == null && !as)
    return (
      <img
        {...image}
        className={className}
        // Or it is stretched to the width of the form. An inline style would
        // win over the classes.
        style={className ? style : { alignSelf: "flex-start", ...style }}
      />
    );

  const Component = safeElement(as, content != null || !!image);
  return (
    <Component className={className} style={style}>
      {image ? (
        <>
          <img {...image} />
          {content}
        </>
      ) : (
        content
      )}
    </Component>
  );
};

export default ContentField;
