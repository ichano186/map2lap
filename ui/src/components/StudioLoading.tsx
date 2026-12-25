import {useEffect, useState} from "react";
import {get} from "../api";
import type {AssetGroups} from "../types";

const LOOK = 1000;      // ms between two looks at the server

/** What stands in Track Studio's place while it opens. Pure. */
export function studioWait(assets: AssetGroups | null) {
  const studio = assets?.groups.studio;
  if (!studio || studio.ready) return "Loading Track Studio…";
  return `Track Studio is still loading (${studio.percent} %). ${assets.error ? `${assets.error} Map2Lap tries again.` : "It opens by itself."}`;
}

/** Track Studio's models follow after the first start of Map2Lap (src/app/assetloader.py): say how far they are. */
export function StudioLoading() {
  const [assets, setAssets] = useState<AssetGroups | null>(null);
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const answer = await get<AssetGroups>("/api/assets");
      if (!alive) return;
      setAssets(answer);
      if (answer?.groups?.studio.ready === false) timer = setTimeout(() => void look(), LOOK);
    };
    void look();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return <div className="empty">{studioWait(assets)}</div>;
}
