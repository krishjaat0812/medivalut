import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import {
  Features,
  FinalCta,
  HowItWorks,
  ProblemSection,
  ZkSection,
} from "@/components/landing/Sections";
import { Footer } from "@/components/landing/Footer";
import { VideoBackdrop } from "@/components/landing/VideoBackdrop";

export default function LandingPage() {
  return (
    <main className="relative min-h-screen overflow-x-hidden bg-ink">
      <VideoBackdrop />
      <div className="relative z-10">
        <Navbar />
        <Hero />
        <ProblemSection />
        <HowItWorks />
        <ZkSection />
        <Features />
        <FinalCta />
        <Footer />
      </div>
    </main>
  );
}
