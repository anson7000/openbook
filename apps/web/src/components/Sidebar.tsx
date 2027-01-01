import Button from "./Button";

export default function Sidebar() {
  return (
    <aside aria-label="Sidebar" className="w-64 bg-sidebar h-full">
      <div className="flex flex-col h-full p-4 gap-2">
        <Button text="Open" />
        <Button text="Rename" />
        <Button text="Delete" />
        <Button text="Export" />
      </div>
    </aside>
  );
}
