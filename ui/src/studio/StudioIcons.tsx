const paths = {
  export: "M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7",
  cube: "M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10",
  wheel: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 11Q12 6 22 11 M2 12Q10 11 11 22 M22 12Q14 11 13 22 M12 12v1",
  panelOpen: "M3 4H21V20H3Z M15 4V20 M11 9L8 12 11 15",
  panelClose: "M3 4H21V20H3Z M15 4V20 M8 9L11 12 8 15",
  new: "M5 3h9l5 5v13H5z M14 3v6h5 M9 15h6m-3-3v6",
  open: "M3 19V5h7l2 3h8v3 M3 19l3-8h16l-3 8z",
  save: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  undo: "M4 10h10a6 6 0 0 1 0 12h-2 M9 5l-5 5 5 5",
  redo: "M20 10H10a6 6 0 0 0 0 12h2 M15 5l5 5-5 5",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  fit: "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M9 12h6 M12 9v6",
  pan: "M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3",
  plus: "M4 12h16 M12 4v16",
  minus: "M4 12h16",
  flip: "M2 12h20 M5 8Q12-3 19 8 M5 16q7 11 14 0",
  reverse: "M3 8h17l-4-4 M21 16H4l4 4",
  cycle: "M5 7a8 8 0 1 1-1 8 M5 2v5h5",
  freehand: "M2 17c3-9 9-16 10-12s-7 12-4 14 7-11 9-8-3 7 0 7l5-3",
  cut: "M8.5 8.5 20 20 M8.5 15.5 20 4 M9 6.5a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0 M9 17.5a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0",
  move: "M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3",
  merge: "M2 12h7m-3-3 3 3-3 3 M22 12h-7m3-3-3 3 3 3 M12 4v16",
  select: "M5 3l14 8-6 2-3 6z",
  points: "M5 15V8h10 M2 15h6v6H2z M15 5h6v6h-6z",
  fold: "m6 15 6-6 6 6",
  unfold: "m6 9 6 6 6-6",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15 M10 10v7m4-7v7",
  location: "M12 2v4m0 12v4M2 12h4m12 0h4 M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
};

export function Icon({name, size=17}: {name: keyof typeof paths; size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
