// Landing: the first sight of the UK from a plane window.
import type { SlideWords } from "../words";
import { fieldChart } from "./field-chart";
import { fitSize, textWidth } from "./fit";
import { landscape, type LandscapeOptions } from "./landscape";
import { Column, FACT, Picture, Slide, SITE, Text, WIDTH } from "./parts";

const SIDE = 80;
const ROOM = WIDTH - 2 * SIDE;
const NAVY = "#10264f";
const TIGHT = -0.035;
const CHART_TOP = 520;

// The light changes through the post: dawn on the first slide, deeper for the jobs, clear day at the end.
const VIEWS: Record<"hook" | "job" | "last", Omit<LandscapeOptions, "seed">> = {
  hook: { horizon: 770, sky: ["#0f2f66", "#4c86c0", "#ffd3a6"], haze: "255,221,186", wing: 1075, clouds: [[190, 775, 0.8], [925, 760, 0.62], [590, 790, 0.4]] },
  job: { horizon: 770, sky: ["#123a78", "#4a86c2", "#ffdcb4"], haze: "255,221,186", clouds: [[180, 775, 0.55], [960, 770, 0.6]] },
  last: { horizon: 770, sky: ["#0f58a6", "#2f86cf", "#cfe9f9"], haze: "214,236,250", clouds: [[850, 775, 1.05], [150, 800, 0.8], [520, 930, 0.6, 0.92]] },
};

export function Landing({ words, seed }: { words: SlideWords; seed: number }) {
  if (words.slide === "total") return <Chart words={words} />;
  const job = words.slide === "job";
  const view = VIEWS[words.slide === "join" ? "last" : words.slide];
  return (
    <Slide color="#fff">
      <Picture svg={landscape({ ...view, seed })} />
      {job && <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260, display: "flex", backgroundImage: "linear-gradient(rgba(13,42,23,0), rgba(13,42,23,.75) 80%)" }} />}
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: job ? 78 : 97, display: "flex", flexDirection: "column" }}>
        {job ? <JobText words={words} /> : <Headline big={words.big} line={words.line!} max={153} height={440} />}
      </div>
      {job && <Pin town={words.pin!} />}
      {job && <VisaSign says={words.says} sponsor={words.sponsor!} />}
      {/* On a job slide our name stays outside the sign and away from its words, so it can't read as their signature. */}
      <div style={{ position: "absolute", left: SIDE, right: SIDE, bottom: job ? 42 : 50, display: "flex", justifyContent: job ? "flex-end" : "space-between", textShadow: "0 0 20px #17351c" }}>
        <Text font="landing-700" size={SITE}>VisaSponsorJobsUK</Text>
        {words.foot && <Text font="landing-700" size={SITE}>{words.foot}</Text>}
      </div>
    </Slide>
  );
}

const Headline = ({ big, line, max, height }: { big: string; line: string; max: number; height: number }) => (
  <Column>
    <Text font="landing-700" leading={0.94} spacing={TIGHT} size={fitSize(big, { font: "landing-700", width: ROOM, height, max, min: 70, leading: 0.94, spacing: TIGHT })}>{big}</Text>
    <Text font="landing-600" size={57} leading={1.18} style={{ marginTop: 34 }}>{line}</Text>
  </Column>
);

const JobText = ({ words }: { words: SlideWords }) => (
  <Column>
    <Text font="landing-700" leading={0.95} spacing={TIGHT} size={fitSize(words.big, { font: "landing-700", width: ROOM, height: 270, max: 130, min: FACT, leading: 0.95, spacing: TIGHT })}>{words.big}</Text>
    <Text font="landing-600" size={51} leading={1.16} style={{ marginTop: 28 }}>{words.line!}</Text>
    <Text font="landing-700" size={76} leading={1.1} spacing={-0.015} style={{ marginTop: 26 }}>{words.pay!}</Text>
    {words.hours && <Text font="landing-600" size={48} leading={1.16} style={{ marginTop: 2 }}>{words.hours}</Text>}
  </Column>
);

// The employer's words on a white sign of their own. They're why people stop, so short ones are drawn bigger.
const VisaSign = ({ says, sponsor }: { says?: string; sponsor: string }) => (
  <Column style={{ position: "absolute", left: 60, right: 60, bottom: 116, background: "#fff", color: NAVY, borderRadius: 13, padding: "30px 40px 38px", boxShadow: "0 14px 34px rgba(8,28,14,.45)" }}>
    {says && <Text font="landing-600" size={FACT} style={{ color: "#4b5f86", marginBottom: 8 }}>{says}</Text>}
    <Text font="landing-700" leading={1.16} size={fitSize(sponsor, { font: "landing-700", width: 880, height: 176, max: 72, min: FACT, leading: 1.16 })}>{sponsor}</Text>
  </Column>
);

// The town's sign, standing in the fields.
const Pin = ({ town }: { town: string }) => (
  <div style={{ position: "absolute", left: 394, width: 660, top: 724, display: "flex", flexDirection: "column", alignItems: "center" }}>
    <div style={{ display: "flex", background: "#fff", color: NAVY, borderRadius: 13, padding: "18px 34px 24px" }}>
      <Text font="landing-700" leading={1} size={fitSize(town, { font: "landing-700", width: 590, height: 65, max: 65, min: FACT, leading: 1 })}>{town}</Text>
    </div>
    <div style={{ display: "flex", width: 8, height: 92, background: "#fff" }} />
    <div style={{ display: "flex", width: 37, height: 18, borderRadius: 18, background: "#fff", marginTop: -9 }} />
  </div>
);

function Chart({ words }: { words: SlideWords }) {
  const { svg, fields } = fieldChart(words.towns!, CHART_TOP);
  return (
    <Slide color={NAVY}>
      <Picture svg={svg} />
      <div style={{ position: "absolute", left: SIDE, right: SIDE, top: 66, display: "flex", flexDirection: "column" }}>
        <Text font="landing-700" leading={0.94} spacing={TIGHT} size={fitSize(words.big, { font: "landing-700", width: ROOM, height: 260, max: 136, min: 70, leading: 0.94, spacing: TIGHT })}>{words.big}</Text>
        <Text font="landing-600" size={52} leading={1.18} style={{ marginTop: 22 }}>{words.line!}</Text>
      </div>
      {fields.map(({ name, n, label }, i) => {
        // The biggest town's number fills its field; the others are one line each, or two if it's narrow.
        const tall = label.height > 320;
        const count = n.toLocaleString("en-GB");
        const number = fitSize(count, { font: "landing-700", width: label.width, height: label.height, max: tall ? 230 : 74, min: FACT, leading: 0.9, spacing: TIGHT });
        const town = fitSize(name, { font: "landing-700", width: label.width, height: tall ? 160 : 56, max: tall ? 72 : 50, min: FACT, leading: 1 });
        const oneLine = !tall && textWidth(count, "landing-700", number, TIGHT) + 16 + textWidth(name, "landing-700", town) < label.width;
        return (
          <div
            key={name}
            style={{
              position: "absolute", ...label, display: "flex", flexDirection: oneLine ? "row" : "column", alignItems: oneLine ? "baseline" : "center", justifyContent: "center",
              ...(oneLine && { top: label.top + label.height / 2 - 46, height: 92 }), color: i === 0 ? "#fff" : "#13291a",
            }}
          >
            <Text font="landing-700" size={number} leading={0.9} spacing={TIGHT} style={{ marginRight: oneLine ? 16 : 0 }}>{count}</Text>
            <Text font="landing-700" size={town} leading={1} style={{ textAlign: "center" }}>{name}</Text>
          </div>
        );
      })}
    </Slide>
  );
}
