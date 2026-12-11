export interface SyntheticSampleSpec {
  id: "chest" | "brain" | "knee";
  label: string;
  filename: string;
  modalityHint: string;
}

export const SYNTHETIC_SAMPLES: SyntheticSampleSpec[] = [
  {
    id: "chest",
    label: "Chest X-ray",
    filename: "synthetic_chest_pa.jpg",
    modalityHint: "Synthetic Radiograph",
  },
  {
    id: "brain",
    label: "Brain MRI",
    filename: "synthetic_brain_axial.jpg",
    modalityHint: "Synthetic MRI",
  },
  {
    id: "knee",
    label: "Knee X-ray",
    filename: "synthetic_knee_ap.jpg",
    modalityHint: "Synthetic Radiograph",
  },
];

export function renderSyntheticSampleDataUrl(id: SyntheticSampleSpec["id"]): string {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 700;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, 600, 700);

  const blurDraw = (px: number, draw: () => void) => {
    ctx.save();
    ctx.filter = `blur(${px}px)`;
    draw();
    ctx.restore();
  };

  if (id === "chest") {
    blurDraw(14, () => {
      ctx.fillStyle = "#3a3a3a";
      ctx.beginPath();
      ctx.ellipse(300, 360, 235, 300, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0d0d0d";
      ctx.beginPath();
      ctx.ellipse(195, 340, 95, 215, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(405, 340, 95, 215, -0.08, 0, Math.PI * 2);
      ctx.fill();
    });
    blurDraw(10, () => {
      ctx.fillStyle = "#8a8a8a";
      ctx.fillRect(280, 60, 40, 540);
      ctx.fillStyle = "#6a6a6a";
      ctx.beginPath();
      ctx.ellipse(335, 470, 85, 100, 0.3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = "rgba(190,190,190,0.35)";
    ctx.lineWidth = 9;
    blurDraw(2, () => {
      for (let i = 0; i < 9; i++) {
        const y = 130 + i * 50;
        ctx.beginPath();
        ctx.moveTo(290, y - 10);
        ctx.quadraticCurveTo(160, y - 30, 95, y + 45);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(310, y - 10);
        ctx.quadraticCurveTo(440, y - 30, 505, y + 45);
        ctx.stroke();
      }
    });
  } else if (id === "brain") {
    blurDraw(3, () => {
      ctx.fillStyle = "#d8d8d8";
      ctx.beginPath();
      ctx.ellipse(300, 350, 215, 275, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    blurDraw(6, () => {
      ctx.fillStyle = "#4a4a4a";
      ctx.beginPath();
      ctx.ellipse(300, 350, 195, 255, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8c8c8c";
      ctx.beginPath();
      ctx.ellipse(300, 350, 170, 230, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    blurDraw(5, () => {
      ctx.fillStyle = "#161616";
      ctx.beginPath();
      ctx.ellipse(262, 330, 24, 70, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(338, 330, 24, 70, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(295, 270, 10, 120);
    });
  } else {
    blurDraw(8, () => {
      const drawRect = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 40);
        ctx.fill();
      };
      drawRect(240, 20, 120, 330, "#9a9a9a");
      drawRect(250, 350, 100, 330, "#8a8a8a");
      ctx.fillStyle = "#b5b5b5";
      ctx.beginPath();
      ctx.ellipse(262, 360, 62, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(338, 360, 62, 48, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    blurDraw(1.5, () => {
      ctx.fillStyle = "#d0d0d0";
      ctx.beginPath();
      ctx.ellipse(300, 300, 28, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#161616";
      ctx.fillRect(240, 392, 120, 8);
    });
  }

  return canvas.toDataURL("image/jpeg", 0.85);
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: "image/jpeg" });
}
