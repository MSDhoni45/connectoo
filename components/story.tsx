"use client";
import { useEffect, useState } from "react";
import { useT } from "@/components/language";
import { Mark } from "@/components/mark";
/** What actually happens when someone uses it: ask, approve, posted. */
export function Story() {
  const { t } = useT(), [step, setStep] = useState(3);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setStep(0);
    const timer = setInterval(() => setStep((s) => (s + 1) % 5), 2200);
    return () => clearInterval(timer);
  }, []);
  return <div className="story" data-step={step}>
    <div className="bubble"><small>{t("You, in your AI app")}</small>{t("Tell everyone our new colours are here.")}</div>
    <div className="draft"><small>{t("Waiting for your yes")}</small><p>{t("Fresh colours just landed. Which one is yours?")}</p><span className="fake">{t("Approve and post")}</span></div>
    <ul><li><Mark id="linkedin" />{t("Posted")}</li><li><Mark id="instagram" />{t("Posted")}</li><li><Mark id="x" />{t("Posted")}</li></ul>
  </div>;
}
