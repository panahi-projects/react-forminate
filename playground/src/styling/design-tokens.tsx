import { useState } from "react";
import { DynamicForm } from "react-forminate";
import "react-forminate/styles.css";
import "./design-tokens.css";
import { schema } from "./schema";

const DesignTokens = () => {
  const [brand, setBrand] = useState("brand-violet");
  return (
    <div className={`card ${brand}`}>
      <p>
        {["default", "brand-violet", "brand-dark"].map((name) => (
          <button key={name} type="button" onClick={() => setBrand(name)}>
            {name}
          </button>
        ))}
      </p>
      <DynamicForm formData={schema} />
    </div>
  );
};

export default DesignTokens;
