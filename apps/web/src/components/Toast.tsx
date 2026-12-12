import { Check } from "lucide-react";

interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink text-white text-sm rounded-full px-5 py-2.5 shadow-lg z-50 flex items-center gap-2"
    >
      <Check className="w-4 h-4 text-peach shrink-0" />
      <span>{message}</span>
    </div>
  );
}
