import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  FileText,
  Layers,
  Menu,
  PlayCircle,
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react";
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
        <circle cx="14" cy="14" r="9.5" />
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
        <circle cx="12" cy="12" r="7.5" />
        <path d="M18 18l6.5 6.5" />
      </>
    ),
  },
  {
    mode: "differential",
    name: "Differential Diagnosis",
    description: "Possible explanations to weigh against clinical context.",
    icon: <path d="M14 24.5V15L5.5 5.5M14 15l8.5-9.5" />,
  },
  {
    mode: "report",
    name: "Radiology Report",
    description: "Findings arranged in a structured report.",
    icon: <path d="M7.5 3.5h13v21h-13zM11 10h6M11 15h6M11 19.5h4" />,
  },
  {
    mode: "comparison",
    name: "Comparative Analysis",
    description: "Observations framed around change and comparison.",
    icon: <path d="M3.5 5.5h8.5v17H3.5zM16 5.5h8.5v17H16z" />,
  },
  {
    mode: "patient_friendly",
    name: "Patient-Friendly Explanation",
    description: "The findings in plain, understandable language.",
    icon: <path d="M4.5 5.5h19v13H13l-5.5 4.5v-4.5H4.5z" />,
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Upload",
    text: "Upload a JPEG, PNG, or DICOM medical study.",
  },
  {
    step: "02",
    title: "Configure",
    text: "Select one of six structured analysis modes.",
  },
  {
    step: "03",
    title: "Inspect",
    text: "Review AI-assisted observations beside the full-resolution viewer.",
  },
  {
    step: "04",
    title: "Export",
    text: "Explore follow-up questions and export PDF or Markdown.",
  },
] as const;

const HERO_HIGHLIGHTS = [
  {
    title: "Accurate Analysis",
    subtitle: null,
    icon: Target,
  },
  {
    title: "Multi-Modal",
    subtitle: "(X-ray · CT · MRI)",
    icon: Layers,
  },
  {
    title: "Fast & Reliable",
    subtitle: null,
    icon: Zap,
  },
  {
    title: "Structured Reports",
    subtitle: null,
    icon: FileText,
  },
] as const;

export function LandingView({ onLaunchWorkspace }: LandingViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div id="landing" className="medvision-view-in medvision-hero-bg min-h-screen text-ink">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-line/50 bg-ivory/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-5 py-3.5 sm:px-10">
          {/* Original MedVision Logo */}
          <a
            className="flex shrink-0 items-center gap-3 text-[22px] font-bold tracking-[-0.02em] text-ink"
            href="#top"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rose/85 bg-gradient-to-br from-white via-ivory to-lav p-1 shadow-sm">
              <img
                src="/medvision-logo.png"
                alt="MedVision logo"
                className="medvision-mark h-full w-full rounded-full object-contain"
              />
            </span>
            <span className="font-sans">MedVision</span>
          </a>

          {/* Center Navigation Links (Desktop) */}
          <nav
            className="hidden items-center gap-2 text-[14px] font-medium md:flex lg:gap-4"
            aria-label="Landing navigation"
          >
            <a
              href="#top"
              className="rounded-full bg-lav px-4 py-1.5 font-semibold text-plum transition-colors"
            >
              Home
            </a>
            <a
              href="#capabilities"
              className="rounded-full px-3.5 py-1.5 text-ink/80 transition-colors hover:bg-lav/50 hover:text-plum"
            >
              Capabilities
            </a>
            <a
              href="#how"
              className="rounded-full px-3.5 py-1.5 text-ink/80 transition-colors hover:bg-lav/50 hover:text-plum"
            >
              How It Works
            </a>
            <a
              href="#about"
              className="rounded-full px-3.5 py-1.5 text-ink/80 transition-colors hover:bg-lav/50 hover:text-plum"
            >
              About
            </a>
          </nav>

          {/* Right CTA + Mobile Menu Toggle */}
          <div className="flex items-center gap-2.5">
            <a
              href="#workspace"
              onClick={(event) => {
                event.preventDefault();
                onLaunchWorkspace();
              }}
              className="medvision-btn hidden px-5 py-2.5 text-[13.5px] sm:inline-flex"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white/80 text-plum transition-colors hover:bg-lav/60 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            className="border-t border-line/60 bg-ivory/95 px-5 py-4 backdrop-blur-md md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="flex flex-col gap-2 text-[14px] font-medium">
              <a
                href="#top"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl bg-lav px-4 py-2.5 font-semibold text-plum"
              >
                Home
              </a>
              <a
                href="#capabilities"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-4 py-2.5 text-ink/85 hover:bg-lav/50 hover:text-plum"
              >
                Capabilities
              </a>
              <a
                href="#how"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-4 py-2.5 text-ink/85 hover:bg-lav/50 hover:text-plum"
              >
                How It Works
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-4 py-2.5 text-ink/85 hover:bg-lav/50 hover:text-plum"
              >
                About
              </a>
              <a
                href="#workspace"
                onClick={(event) => {
                  event.preventDefault();
                  setMobileMenuOpen(false);
                  onLaunchWorkspace();
                }}
                className="medvision-btn mt-2 w-full justify-center py-2.5 sm:hidden"
              >
                <span>Launch Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </nav>
        )}
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          {/* Flowing organic lavender background waves */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 1440 760"
              fill="none"
              preserveAspectRatio="none"
              className="absolute right-0 top-0 h-full w-full opacity-90"
            >
              <defs>
                <linearGradient id="mvWaveTop" x1="0.3" y1="0" x2="1" y2="0.8">
                  <stop offset="0%" stopColor="#EDE4EB" stopOpacity="0" />
                  <stop offset="55%" stopColor="#EDE4EB" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#D8C4CF" stopOpacity="0.55" />
                </linearGradient>
                <linearGradient id="mvWaveBottom" x1="0.2" y1="0.2" x2="1" y2="1">
                  <stop offset="0%" stopColor="#F8F7F4" stopOpacity="0" />
                  <stop offset="50%" stopColor="#EDE4EB" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#D8C4CF" stopOpacity="0.48" />
                </linearGradient>
              </defs>
              <path
                d="M920 -20C820 130 980 260 1180 310C1320 345 1410 420 1460 500V-20H920Z"
                fill="url(#mvWaveTop)"
              />
              <path
                d="M660 760C820 620 980 560 1160 570C1310 578 1400 520 1460 440V760H660Z"
                fill="url(#mvWaveBottom)"
              />
            </svg>
          </div>

          <div className="relative mx-auto max-w-[1320px] px-5 pb-12 pt-8 sm:px-10 lg:pb-16 lg:pt-12">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.98fr_1.12fr] lg:gap-6">
              {/* Left Column: Copy & CTAs */}
              <div className="max-w-[560px]">
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-rose/70 bg-white/85 px-4 py-1.5 text-[13px] font-semibold tracking-[0.01em] text-plum shadow-sm backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-plum" aria-hidden="true" />
                  <span>Multimodal Medical Imaging Intelligence</span>
                </div>

                <h1 className="font-sans text-[clamp(42px,5.4vw,76px)] font-extrabold leading-[1.04] tracking-[-0.03em] text-ink">
                  See Beyond
                  <span className="mt-1 block">
                    <span className="text-ink">the </span>
                    <span className="medvision-title-gradient relative inline-block pb-1">
                      Image.
                      <svg
                        viewBox="0 0 220 18"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1 left-0 w-full"
                      >
                        <path
                          d="M4 12.5C58 4.5 148 3.5 216 11"
                          stroke="#B6A1AE"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                          opacity="0.75"
                        />
                      </svg>
                    </span>
                  </span>
                </h1>

                <p className="mt-6 max-w-[46ch] text-[15.5px] leading-[1.7] text-mute sm:text-[17px]">
                  Intelligent analysis of medical images for accurate findings,
                  multi-view insights, and clear, structured reports to support
                  confident clinical decisions.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <a
                    href="#workspace"
                    onClick={(event) => {
                      event.preventDefault();
                      onLaunchWorkspace();
                    }}
                    className="medvision-btn px-6 py-3 text-[14px]"
                  >
                    <span>Launch Workspace</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <a
                    href="#capabilities"
                    className="medvision-btn-ghost px-6 py-3 text-[14px]"
                  >
                    <PlayCircle className="h-4 w-4 text-plum" aria-hidden="true" />
                    <span>Explore Capabilities</span>
                  </a>
                </div>
              </div>

              {/* Right Column: Seamlessly Blended Project Visual */}
              <div className="relative flex items-center justify-center lg:justify-end">
                <div
                  className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(237,228,235,0.85)_0%,rgba(216,196,207,0.38)_48%,rgba(248,247,244,0)_76%)] blur-2xl"
                  aria-hidden="true"
                />
                <div className="relative w-full max-w-[680px] lg:max-w-[740px] lg:translate-x-4">
                  <img
                    src="/project.png"
                    alt="MedVision AI medical imaging workspace showing chest radiograph analysis and structured AI report"
                    className="medvision-project-blend block h-auto w-full select-none object-contain"
                  />
                </div>
              </div>
            </div>

            {/* Bottom 4-Item Feature Strip */}
            <div className="mt-10 grid grid-cols-2 gap-y-6 border-t border-line/60 pt-8 sm:grid-cols-4 md:divide-x md:divide-line/70 lg:mt-12">
              {HERO_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex flex-col items-center px-3 text-center"
                  >
                    <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-rose/75 bg-white/85 text-plum shadow-sm">
                      <Icon className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
                    </span>
                    <span className="text-[13.5px] font-semibold text-ink">
                      {item.title}
                    </span>
                    {item.subtitle && (
                      <span className="mt-0.5 text-[11.5px] font-medium text-mute">
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Capabilities Section */}
        <section
          id="capabilities"
          className="mx-auto max-w-[1320px] px-5 py-16 sm:px-10 lg:py-24"
        >
          <div className="mb-10 max-w-[640px]">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-mauve">
              Analysis Modes
            </p>
            <h2 className="font-serif text-[clamp(34px,4.2vw,56px)] font-light text-plum">
              Six ways to read an image
            </h2>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.mode}
                className="group grid grid-cols-[44px_1fr] items-center gap-5 py-6 transition-colors duration-200 hover:bg-white/60 sm:px-4 md:grid-cols-[44px_1fr_1.1fr_auto]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rose/70 bg-lav/70 text-plum transition-colors group-hover:bg-lav">
                  <svg
                    viewBox="0 0 28 28"
                    aria-hidden="true"
                    className="h-5 w-5 fill-none stroke-current stroke-[1.35]"
                  >
                    {cap.icon}
                  </svg>
                </div>
                <h3 className="font-serif text-[26px] font-light text-ink sm:text-[29px]">
                  {cap.name}
                </h3>
                <p className="col-start-2 text-sm text-mute md:col-start-auto sm:text-[15px]">
                  {cap.description}
                </p>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace(cap.mode)}
                  className="col-start-2 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-plum opacity-85 transition-all hover:opacity-100 group-hover:translate-x-0.5 md:col-start-auto"
                >
                  <span>Open mode</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how"
          className="mx-auto max-w-[1320px] px-5 py-16 sm:px-10 lg:py-24"
        >
          <div className="mb-10 max-w-[640px]">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-mauve">
              Workflow
            </p>
            <h2 className="font-serif text-[clamp(34px,4.2vw,56px)] font-light text-plum">
              How it works
            </h2>
          </div>

          <ol className="grid list-none grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <li
                key={item.step}
                className="flex flex-col justify-between rounded-[16px] border border-line/85 bg-white/75 p-6 shadow-card transition-transform duration-200 hover:-translate-y-0.5"
              >
                <b className="mb-4 block font-serif text-[52px] font-light leading-none text-mauve">
                  {item.step}
                </b>
                <div>
                  <h3 className="mb-1.5 font-serif text-[22px] font-normal text-plum">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-mute">{item.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* About / Clinical Safety Principle Section */}
        <section id="about" className="medvision-band-gradient py-16 lg:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-10">
            <div className="max-w-[780px]">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-plum/75">
                Clinical Safety Principle
              </p>
              <h2 className="mb-6 font-serif text-[clamp(34px,4.2vw,56px)] font-light text-plum">
                Assistance, not a diagnosis
              </h2>
              <p className="max-w-[36ch] font-serif text-[clamp(22px,2.5vw,32px)] font-light leading-[1.42] text-ink/90">
                MedVision is a support tool for medical image analysis. It does
                not replace assessment by a qualified medical professional.
              </p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="relative overflow-hidden py-16 text-center lg:py-24">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_70%_at_50%_50%,rgba(237,228,235,0.65)_0%,rgba(248,247,244,0)_75%)]"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-[1320px] px-5 sm:px-10">
            <h2 className="mb-8 font-serif text-[clamp(36px,4.4vw,60px)] font-light text-plum">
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
              <span>Launch Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/80 bg-white/40">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-mute sm:px-10">
          <span>
            <b className="font-semibold text-ink">MedVision</b>. AI-assisted
            medical image analysis.
          </span>
          <nav
            className="flex flex-wrap items-center gap-5 sm:gap-7"
            aria-label="Footer navigation"
          >
            <a href="#about" className="hover:text-plum hover:underline hover:underline-offset-[6px]">
              About
            </a>
            <a
              href="#capabilities"
              className="hover:text-plum hover:underline hover:underline-offset-[6px]"
            >
              Capabilities
            </a>
            <a href="#how" className="hover:text-plum hover:underline hover:underline-offset-[6px]">
              How It Works
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
