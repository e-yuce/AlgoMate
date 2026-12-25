import React from "react";
import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "@/app/App";
import { IndexedDbRepository } from "@/storage/indexedDbRepository";

async function clearIndexedDb() {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("algomate_v2_db");
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe("End-to-End Local Workspace Flow & Reload Persistence", () => {
  beforeEach(async () => {
    await clearIndexedDb();
  });

  it("completes CSV import (Turkish) -> Recommendation -> Draft -> Reload Persistence -> Experiment Outcome (+1 pp)", async () => {
    const repo1 = new IndexedDbRepository();
    const { unmount } = render(<App repository={repo1} />);

    // 1. Wait for workspace to finish loading demo account
    await waitFor(() => {
      expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Demo workspace active/i)).toBeInTheDocument();

    // 2. Switch output language to Turkish (TR)
    fireEvent.click(screen.getByRole("button", { name: /^TR$/i }));

    // 3. Navigate to Data & Posts and paste a 6-post Turkish CSV (Carousel 4% saves vs Reel 2% saves)
    fireEvent.click(screen.getByRole("button", { name: /Import CSV/i }));
    await waitFor(() => {
      expect(screen.getByText(/1\. Upload or Paste CSV/i)).toBeInTheDocument();
    });

    const csvPayload = [
      "account_id,post_id,published_at,measurement_window_hours,format,topic,reach,saves,comments,shares,title",
      "@sinav.kocu,TR-C1,2026-05-01T19:30:00+03:00,48,Carousel,Study Productivity,1000,20,5,10,Sınav haftası planı",
      "@sinav.kocu,TR-C2,2026-05-03T19:45:00+03:00,48,Carousel,Study Productivity,1000,40,10,12,Özet kontrol listesi",
      "@sinav.kocu,TR-C3,2026-05-05T20:00:00+03:00,48,Carousel,Study Productivity,1000,60,15,14,Aktif tekrar rehberi",
      "@sinav.kocu,TR-R1,2026-05-02T20:30:00+03:00,48,Reel,Study Productivity,1000,10,20,10,Akşam odak bloğu",
      "@sinav.kocu,TR-R2,2026-05-04T20:45:00+03:00,48,Reel,Study Productivity,1000,20,30,12,Masa düzeni rutini",
      "@sinav.kocu,TR-R3,2026-05-06T21:00:00+03:00,48,Reel,Study Productivity,1000,30,40,15,Soru çözüm turu",
    ].join("\n");

    const textarea = screen.getByLabelText(/Or paste CSV text directly/i);
    fireEvent.change(textarea, { target: { value: csvPayload } });

    const importBtn = await screen.findByRole("button", {
      name: /Import 6 Valid Post\(s\)/i,
    });
    fireEvent.click(importBtn);

    // 4. Back on Today's Plan, verify Turkish Carousel recommendation appears with no demo banner
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Sınavdan önce kontrol ettiğim 5 şey/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Demo workspace active/i)).not.toBeInTheDocument();

    // 5. Turn into Draft & edit notes + Save
    fireEvent.click(screen.getByRole("button", { name: /Turn into Draft/i }));
    await waitFor(() => {
      expect(screen.getByText(/Template Mode \(Offline/i)).toBeInTheDocument();
    });

    const notesBox = screen.getByLabelText(/Personal Voice \/ Editing Notes/i);
    fireEvent.change(notesBox, {
      target: { value: "Kendi çalışma masamdan kısa bir örnek ekle." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    // 6. Simulate full page reload by unmounting and mounting a fresh <App /> reading IndexedDB
    unmount();
    const repo2 = new IndexedDbRepository();
    render(<App repository={repo2} />);

    await waitFor(() => {
      expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
    });

    // Navigate to Draft Studio and confirm the edited Turkish draft survived reload
    fireEvent.click(screen.getByRole("button", { name: /Draft Studio/i }));
    await waitFor(() => {
      expect(
        screen.getByDisplayValue(/Kendi çalışma masamdan kısa bir örnek ekle\./i),
      ).toBeInTheDocument();
    });

    // 7. Create Experiment from Draft (freezing 4.0% reference median)
    fireEvent.click(screen.getByRole("button", { name: /Track as Experiment/i }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Freeze Baseline & Start Experiment/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Frozen Reference Group/i)).toBeInTheDocument();
    });
    expect(screen.getByText("4.0%")).toBeInTheDocument();

    // 8. Record manual outcome: 50 saves / 1000 reach (5.0%) at 48h -> +1.0 pp while reference stays 4.0%
    fireEvent.click(screen.getByRole("button", { name: /Record Outcome/i }));
    fireEvent.change(screen.getByLabelText(/Reach \*/i), { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText(/saves \*/i), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Outcome/i }));

    await waitFor(() => {
      expect(screen.getByText("5.0%")).toBeInTheDocument();
    });
    expect(screen.getByText("+1.0 pp")).toBeInTheDocument();
    expect(screen.getByText("4.0%")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("NaN");
    expect(document.body.textContent).not.toContain("Infinity");
  });

  it("supports rejecting a recommendation for an alternative and dynamically changing tone in Draft Studio", async () => {
    const repo = new IndexedDbRepository();
    render(<App repository={repo} />);

    await waitFor(() => {
      expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
    });

    const initialHeading = screen.getByRole("heading", { level: 2 }).textContent;
    fireEvent.click(screen.getByRole("button", { name: /Try another option/i }));
    fireEvent.click(screen.getByRole("button", { name: /Try a different format/i }));

    await waitFor(() => {
      const nextHeading = screen.getByRole("heading", { level: 2 }).textContent;
      expect(nextHeading).not.toBe(initialHeading);
    });

    // Open draft and test tone switching
    fireEvent.click(screen.getByRole("button", { name: /Turn into Draft/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Caption/i)).toBeInTheDocument();
    });

    const captionBefore = (screen.getByLabelText(/Caption/i) as HTMLTextAreaElement).value;
    fireEvent.click(screen.getByRole("button", { name: /^Direct$/i }));

    await waitFor(() => {
      const captionAfter = (screen.getByLabelText(/Caption/i) as HTMLTextAreaElement).value;
      expect(captionAfter).not.toBe(captionBefore);
    });
  });
});
