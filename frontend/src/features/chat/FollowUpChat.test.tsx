import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FollowUpChat } from "./FollowUpChat";

describe("FollowUpChat", () => {
  it("displays non-diagnostic MockBackend banner, suggested prompt selection, and sends message", async () => {
    const onSend = vi.fn(async () => undefined);
    render(
      <FollowUpChat
        reportId="12345678-1234-4123-8123-1234567890ab"
        backendUsed="mock"
        messages={[]}
        loading={false}
        error={null}
        onSendMessage={onSend}
      />
    );

    expect(screen.getByText(/MockBackend active/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Summarize the main limitations/i }));
    fireEvent.click(screen.getByRole("button", { name: "Send follow-up question" }));

    expect(onSend).toHaveBeenCalledWith("Summarize the main limitations of this report.");
  });
});
