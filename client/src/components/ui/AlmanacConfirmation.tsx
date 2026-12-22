import * as Alert from "@radix-ui/react-alert-dialog";
import { X } from "lucide-react";
import type { ReactElement } from "react";
import { AlertDialogOverlay } from "./alert-dialog";

const actionStyle = {
  padding: "var(--roads-spacing-component-xs) var(--roads-spacing-component-l)",
  borderRadius: "var(--roads-radius-2xs)",
};

/** Almanac default modal, title-only header and Cancel + primary footer. */
export function AlmanacConfirmation({ trigger, title, description, onConfirm }: {
  trigger: ReactElement;
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  return (
    <Alert.Root>
      <Alert.Trigger asChild>{trigger}</Alert.Trigger>
      <Alert.Portal>
        <AlertDialogOverlay />
        <Alert.Content className="fixed z-50 flex flex-col overflow-auto" style={{
          left: "50%", top: "50%", transform: "translate(-50%, -50%)",
          width: "calc(100% - var(--roads-spacing-component-2xl))", maxWidth: 512,
          maxHeight: "calc(100dvh - var(--roads-spacing-component-2xl))",
          background: "var(--roads-bg-primary)", color: "var(--roads-text-primary)",
          borderRadius: "var(--roads-radius-xs)", boxShadow: "0 16px 32px rgba(39,51,51,.24)",
        }}>
          <header className="flex items-center justify-between" style={{ padding: "var(--roads-spacing-component-xl)" }}>
            <Alert.Title className="headline-200">{title}</Alert.Title>
            <Alert.Cancel aria-label="Close" style={{
              padding: "var(--roads-spacing-component-xs)", borderRadius: "var(--roads-radius-round)",
              color: "var(--roads-icon-dark)",
            }}>
              <X size={16} aria-hidden />
            </Alert.Cancel>
          </header>
          <Alert.Description className="body-100" style={{
            padding: "var(--roads-spacing-component-xl)",
            boxShadow: "inset 0 1px var(--roads-border-subtle), inset 0 -1px var(--roads-border-subtle)",
          }}>{description}</Alert.Description>
          <footer className="flex flex-wrap justify-end" style={{
            padding: "var(--roads-spacing-component-xl)", gap: "var(--roads-spacing-component-l)",
          }}>
            <Alert.Cancel className="label-strong" style={actionStyle}>Cancel</Alert.Cancel>
            <Alert.Action className="label-strong" onClick={onConfirm} style={{
              ...actionStyle, background: "var(--roads-bg-action)", color: "var(--roads-text-reverse)",
            }}>Confirm</Alert.Action>
          </footer>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}
