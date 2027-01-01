import Button from "./Button";

export default function Topbar() {
  return (
    <div className="bg-sidebar h-16">
      <div className="flex h-full items-center gap-2 p-4">
        <Button text="Create" />
        <Button text="Import" />
      </div>
    </div>
  );
}
