import Button from "./Button";

export default function Sidebar() {
  return (
    <aside
      aria-label="Sidebar"
      className="fixed inset-y-0 right-0 w-64 bg-sidebar"
    >
      <div className="flex flex-col h-full p-4 gap-2">
        <Button text="Open" />
        <Button text="Rename" />
        <Button text="Delete" />
        <Button text="Export" />
      </div>
    </aside>
  );
}
