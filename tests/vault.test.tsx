import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VaultCounter } from "@/components/chat/Vault";
import { createViewerStore } from "@/lib/store/viewer";
import { useRoom } from "@/lib/store/room";

describe("VaultCounter", () => {
  it("shows only the number of held messages, never their content", () => {
    const store = createViewerStore("t");
    useRoom.getState().replaceAll(
      [
        {
          id: "h1",
          authorId: "raju",
          text: "KOHLI GAYA 😭 RIP",
          writtenAt: 250,
          authorDelay: 4,
          annotation: null,
        },
        {
          id: "h2",
          authorId: "priya",
          text: "Pandya fifty!! 🔥",
          writtenAt: 740,
          authorDelay: 0,
          annotation: null,
        },
      ],
      0,
    );
    store.setState({ vault: ["h1", "h2"], visibleIdx: 0 });
    const { container } = render(<VaultCounter store={store} />);
    expect(screen.getByTestId("vault-count").textContent).toBe("2");
    const html = container.innerHTML;
    for (const leak of ["KOHLI", "GAYA", "😭", "RIP", "fifty", "🔥", "raju", "priya", "Pandya"]) {
      expect(html).not.toContain(leak);
    }
  });
  it("renders nothing when the vault is empty", () => {
    const store = createViewerStore("t2");
    const { container } = render(<VaultCounter store={store} />);
    expect(container.innerHTML).toBe("");
  });
});
