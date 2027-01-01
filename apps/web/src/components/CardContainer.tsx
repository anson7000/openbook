import Card from "./Card";

export default function CardContainer() {
  return (
    <div className="flex p-4 gap-8 flex-wrap">
      <Card />
      <Card />
      <Card />
    </div>
  );
}
