import { platform } from "./platforms";
/** What the writing screen needs to know about one account. */
export const spec = (id: string, platformId: string, handle: string, via?: string | null) => { const p = platform(platformId, via)!;
  return { id, platform: platformId, handle, max: p.post?.maxText ?? 0, photos: p.post?.photos ?? 1, first: !!p.first, story: platformId === "instagram", acts: Object.fromEntries(Object.entries(p.acts ?? {}).map(([k, a]) => [k, a.max])), name: p.name, label: `${p.name} (${handle})`, image: !!p.post?.accepts.includes("image"), video: !!p.post?.accepts.includes("video"), required: p.post?.media === "required", details: !!p.post?.video }; };
