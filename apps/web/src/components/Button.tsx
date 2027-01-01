interface ButtonProps {
  onClick?: () => void;
  text: string;
}

export default function Button({ onClick, text }: ButtonProps) {
  return (
    <button
      className="rounded-md px-4 py-2 bg-sidebar-accent text-sidebar-background hover:bg-sidebar-foreground/80"
      onClick={onClick}
    >
      {text}
    </button>
  );
}
