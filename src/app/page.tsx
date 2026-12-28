import dynamic from "next/dynamic";
import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";

const ProductExplainer = dynamic(
  () =>
    import("@/components/landing/product-explainer").then((m) => ({
      default: m.ProductExplainer,
    })),
  { loading: () => null },
);
const FilingIntro = dynamic(() =>
  import("@/components/landing/filing-intro").then((m) => ({
    default: m.FilingIntro,
  })),
);
const ValueProps = dynamic(() =>
  import("@/components/landing/value-props").then((m) => ({
    default: m.ValueProps,
  })),
);
const HowItWorks = dynamic(() =>
  import("@/components/landing/how-it-works").then((m) => ({
    default: m.HowItWorks,
  })),
);
const Stats = dynamic(() =>
  import("@/components/landing/stats").then((m) => ({ default: m.Stats })),
);
const Audiences = dynamic(() =>
  import("@/components/landing/audiences").then((m) => ({
    default: m.Audiences,
  })),
);
const DesignPartner = dynamic(() =>
  import("@/components/landing/design-partner").then((m) => ({
    default: m.DesignPartner,
  })),
);
const Footer = dynamic(() =>
  import("@/components/landing/footer").then((m) => ({ default: m.Footer })),
);

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1">
        <Hero />
        <ProductExplainer />
        <FilingIntro />
        <ValueProps />
        <HowItWorks />
        <Stats />
        <Audiences />
        <DesignPartner />
      </main>
      <Footer />
    </>
  );
}
