import type { CSSProperties, ReactNode } from "react";
import type { AnalysisType } from "../../types/api";

interface LandingViewProps {
  onLaunchWorkspace: (mode?: AnalysisType) => void;
}

interface CapabilityItem {
  mode: AnalysisType;
  name: string;
  description: string;
  icon: ReactNode;
}

const CAPABILITIES: CapabilityItem[] = [
  {
    mode: "general",
    name: "General Analysis",
    description: "A clear first overview of what the image shows.",
    icon: (
      <>
        <circle cx="14" cy="14" r="10" />
        <circle cx="14" cy="14" r="3" />
      </>
    ),
  },
  {
    mode: "findings",
    name: "Detailed Findings",
    description: "A closer, structure-by-structure description.",
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M18 18l7 7" />
      </>
    ),
  },
  {
    mode: "differential",
    name: "Differential Diagnosis",
    description: "Possible explanations to weigh against clinical context.",
    icon: <path d="M14 25V15L5 5M14 15l9-10" />,
  },
  {
    mode: "report",
    name: "Radiology Report",
    description: "Findings arranged in a structured report.",
    icon: <path d="M7 3h14v22H7zM11 10h6M11 15h6M11 20h4" />,
  },
  {
    mode: "comparison",
    name: "Comparative Analysis",
    description: "Observations framed around change and comparison.",
    icon: <path d="M3 5h9v18H3zM16 5h9v18h-9z" />,
  },
  {
    mode: "patient_friendly",
    name: "Patient-Friendly Explanation",
    description: "The findings in plain, understandable language.",
    icon: <path d="M4 5h20v14H13l-6 5v-5H4z" />,
  },
];

const HOW_IT_WORKS = [
  { step: "01", text: "Upload a medical image." },
  { step: "02", text: "Select an analysis mode." },
  { step: "03", text: "Review AI-assisted findings." },
  { step: "04", text: "Explore the structured report." },
] as const;

const SLICE_LAYERS = [-2, -1, 0, 1, 2] as const;

export function LandingView({ onLaunchWorkspace }: LandingViewProps) {
  return (
    <div id="landing" className="medvision-view-in min-h-screen bg-ivory text-ink">
      <header className="flex flex-wrap items-center justify-between gap-4 px-[5vw] py-[18px]">
        <a
          className="flex items-center gap-2.5 font-serif text-[25px] font-normal text-plum"
          href="#top"
        >
          <img
            src="/medvision-logo.png"
            alt=""
            className="h-[46px] w-auto mix-blend-multiply"
          />
          <span>MedVision</span>
        </a>

        <nav className="flex flex-wrap items-center gap-4 sm:gap-7" aria-label="Landing navigation">
          <a
            href="#about"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            About
          </a>
          <a
            href="#capabilities"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            Capabilities
          </a>
          <a
            href="#how"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            How It Works
          </a>
          <a
            href="#workspace"
            onClick={(event) => {
              event.preventDefault();
              onLaunchWorkspace();
            }}
            className="medvision-btn"
          >
            Launch Workspace
          </a>
        </nav>
      </header>

      <main id="top">
        <section
          id="about"
          className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-10 px-[5vw] pb-16 pt-12 min-[901px]:grid-cols-[1.1fr_1fr] min-[901px]:pb-24"
        >
          <div>
            <h1 className="font-serif text-[clamp(52px,7.4vw,112px)] font-light leading-[1.1] tracking-[-0.015em] text-plum">
              See beyond
              <br />
              the image.
            </h1>
            <p className="mb-3 mt-7 font-serif text-[26px] font-light leading-[1.35]">
              Intelligent medical image analysis, designed for clarity.
            </p>
            <p className="max-w-[50ch] text-mute">
              MedVision helps you analyze medical images, explore visual findings
              and create structured reports with AI assistance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#workspace"
                onClick={(event) => {
                  event.preventDefault();
                  onLaunchWorkspace();
                }}
                className="medvision-btn"
              >
                Launch Workspace
              </a>
              <a href="#capabilities" className="medvision-btn-ghost">
                Explore Capabilities
              </a>
            </div>
          </div>

          <div
            className="medvision-plate grid aspect-[4/5] max-h-[640px] w-full max-w-[500px] place-items-center justify-self-center overflow-hidden min-[901px]:justify-self-end"
            role="img"
            aria-label="Artistic illustration of layered imaging slices"
          >
            <div className="medvision-stack relative col-start-1 row-start-1 aspect-square w-[72%]">
              {SLICE_LAYERS.map((z) => {
                const scale = 1 - Math.abs(z) * 0.1;
                const layerStyle: CSSProperties = {
                  transform: `translateZ(${z * 54}px)`,
                  opacity: 0.8 + z * 0.15,
                };
                return (
                  <svg
                    key={z}
                    viewBox="0 0 200 200"
                    style={layerStyle}
                    className="pointer-events-none absolute inset-0 h-full w-full fill-none stroke-mauve stroke-[0.7]"
                    aria-hidden="true"
                  >
                    <g
                      transform={`translate(100 100) scale(${scale}) translate(-100 -100)`}
                    >
                      <path d="M100 22C160 20 188 62 184 108S148 178 100 174 20 156 16 108 40 24 100 22Z" />
                      <path d="M88 52C52 46 34 82 40 118s30 38 46 22 14-82 2-88ZM112 52c36-6 54 30 48 66s-30 38-46 22-14-82-2-88Z" />
                      <circle cx="100" cy="152" r="11" />
                    </g>
                  </svg>
                );
              })}
            </div>

            <img
              src="/medvision-logo.png"
              alt=""
              className="medvision-mark pointer-events-none z-[1] col-start-1 row-start-1 w-[76%] select-none"
            />
          </div>
        </section>

        <section
          id="capabilities"
          className="mx-auto max-w-[1400px] px-[5vw] py-16 sm:py-24"
        >
          <h2 className="mb-10 font-serif text-[clamp(36px,4.4vw,60px)] font-light leading-[1.1] tracking-[-0.015em] text-plum">
            Six ways to read an image
          </h2>
          <div>
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.mode}
                className="grid grid-cols-[40px_1fr] items-center gap-6 border-t border-line py-[30px] transition-[padding] duration-200 hover:pl-3 min-[901px]:grid-cols-[48px_1fr_1.2fr]"
              >
                <svg
                  viewBox="0 0 28 28"
                  aria-hidden="true"
                  className="h-7 w-7 fill-none stroke-plum stroke-[1.3]"
                >
                  {cap.icon}
                </svg>
                <h3 className="font-serif text-[30px] font-light leading-[1.1] tracking-[-0.015em]">
                  {cap.name}
                </h3>
                <p className="col-start-2 text-mute min-[901px]:col-start-auto">
                  {cap.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="how"
          className="mx-auto max-w-[1400px] px-[5vw] py-16 sm:py-24"
        >
          <h2 className="mb-10 font-serif text-[clamp(36px,4.4vw,60px)] font-light leading-[1.1] tracking-[-0.015em] text-plum">
            How it works
          </h2>
          <ol className="grid list-none grid-cols-1 gap-8 min-[561px]:grid-cols-2 min-[901px]:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <li key={item.step}>
                <b className="block font-serif text-[64px] font-light leading-[1.1] text-mauve">
                  {item.step}
                </b>
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-lav">
          <div className="mx-auto max-w-[1400px] px-[5vw] py-16 sm:py-24">
            <h2 className="mb-10 font-serif text-[clamp(36px,4.4vw,60px)] font-light leading-[1.1] tracking-[-0.015em] text-plum">
              Assistance, not a diagnosis
            </h2>
            <p className="max-w-[34ch] font-serif text-[clamp(22px,2.6vw,32px)] font-light leading-[1.45]">
              MedVision is a support tool for medical image analysis. It does not
              replace assessment by a qualified medical professional.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-[1400px] px-[5vw] py-16 text-center sm:py-24">
          <h2 className="mb-10 font-serif text-[clamp(36px,4.4vw,60px)] font-light leading-[1.1] tracking-[-0.015em] text-plum">
            Bring an image into focus.
          </h2>
          <a
            href="#workspace"
            onClick={(event) => {
              event.preventDefault();
              onLaunchWorkspace();
            }}
            className="medvision-btn"
          >
            Launch Workspace
          </a>
        </section>
      </main>

      <footer className="flex flex-wrap justify-between gap-5 border-t border-line px-[5vw] py-9 text-mute">
        <span>
          <b className="font-semibold text-ink">MedVision</b>. AI-assisted
          medical image analysis.
        </span>
        <nav className="flex flex-wrap items-center gap-4 sm:gap-7" aria-label="Footer navigation">
          <a
            href="#about"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            About
          </a>
          <a
            href="#capabilities"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            Capabilities
          </a>
          <a
            href="#how"
            className="hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            How It Works
          </a>
        </nav>
      </footer>
    </div>
  );
}
