/**
 * FormBlock — A form block builder embedded in Tiptap
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useState } from "react";
import { motionAlert } from "@/components/ui/modal";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    formBlock: {
      setFormBlock: () => ReturnType;
    };
  }
}

function FormBlockView(props: any) {
  const { node, updateAttributes } = props;
  const [fields, setFields] = useState<{name: string, type: string}[]>(node.attrs.fields || []);
  const [editing, setEditing] = useState(node.attrs.fields.length === 0);

  const addField = () => {
    const newFields = [...fields, { name: "New Field", type: "text" }];
    setFields(newFields);
    updateAttributes({ fields: newFields });
  };

  const updateField = (index: number, name: string, type: string) => {
    const newFields = [...fields];
    newFields[index] = { name, type };
    setFields(newFields);
    updateAttributes({ fields: newFields });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await motionAlert("Form submitted successfully!");
  };

  return (
    <NodeViewWrapper className="form-block not-prose my-4 p-4 border border-[var(--color-border)] rounded-xl bg-[var(--color-surface)]" data-type="formBlock">
      <div className="flex justify-between mb-4">
        <h3 className="font-semibold text-lg">Form</h3>
        <button onClick={() => setEditing(!editing)} className="text-sm px-2 py-1 bg-[var(--color-bg-secondary)] rounded-md hover:bg-[var(--color-border)]">
          {editing ? "Preview" : "Edit fields"}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-col gap-3">
          {fields.map((f, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input 
                type="text" 
                value={f.name}
                onChange={e => updateField(i, e.target.value, f.type)}
                className="flex-1 rounded-md border border-[var(--color-border)] px-2 py-1 text-sm bg-[var(--color-bg-secondary)]" 
              />
              <select 
                value={f.type}
                onChange={e => updateField(i, f.name, e.target.value)}
                className="rounded-md border border-[var(--color-border)] px-2 py-1 text-sm bg-[var(--color-bg-secondary)]"
              >
                <option value="text">Text</option>
                <option value="email">Email</option>
                <option value="number">Number</option>
                <option value="checkbox">Checkbox</option>
              </select>
            </div>
          ))}
          <button onClick={addField} className="self-start mt-2 px-3 py-1.5 text-sm rounded bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)]">+ Add property</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {fields.map((f, i) => (
            <div key={i} className="flex flex-col gap-1">
              <label className="text-sm font-medium">{f.name}</label>
              <input 
                type={f.type === 'checkbox' ? 'checkbox' : f.type} 
                placeholder={`Enter ${f.name}`}
                className="rounded-md border border-[var(--color-border)] px-3 py-2 text-sm bg-[var(--color-bg-primary)] w-full"
                autoFocus={i === 0}
              />
            </div>
          ))}
          <button type="submit" className="self-end px-4 py-2 mt-2 bg-[var(--color-accent)] text-white rounded-lg font-medium hover:opacity-90">
            Submit
          </button>
        </form>
      )}
    </NodeViewWrapper>
  );
}

export const FormBlock = Node.create({
  name: "formBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      fields: { default: [] },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='formBlock']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "formBlock" })];
  },

  addCommands() {
    return {
      setFormBlock:
        () =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              fields: [{ name: "Name", type: "text" }, { name: "Email", type: "email" }],
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(FormBlockView);
  },
});
