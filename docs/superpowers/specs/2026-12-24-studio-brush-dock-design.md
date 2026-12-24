# The block below the view in Design

Status: approved.

## Intent

The seven brush sliders fill the whole width below the view. Stacked, they leave room there for what else the tool in hand needs,
so the author does not have to go back to the left panel or open a window.

## Approaches

1. **Sliders in two stacks of up to four, name, slider and number on one line.** Fits the height the block has now and frees more than half
   the width. **Chosen.**
2. Keep four columns and make them narrower. Leaves too little room for a colour field.

## Behaviour

- Left: the seven brush values, stacked. What a brush does not have stays greyed out.
- Right: the textures, **Library…**, **Mix** and the colour of Ground textures, always open. Greyed out for the other brushes.
  The window **Texture** is gone. **Paint** and **Erase** stay in the left panel.
- With no brush in the hand, the block shows **Turn**, **Raise** and **Size** with sliders instead.
  They leave the left panel. One drag of a slider is one undo step, and several objects keep their differences.
- **Delete with** stays on the left.
- Select and Transform are one tool, **Transform** (T or V), which is in the hand whenever no other tool is. A click selects, a drag moves an object,
  and a drag beside one draws a rectangle. The price: an object can be moved by accident. Undo brings it back.
- The block stays as high as the elevation graph of Layout, so the view does not jump between the tabs.

## Calls made while building

- A texture in another colour shows on its own tile. Another click on the tile brings its own colour back.
- The sliders for Raise and Size cover the useful range (±20 m, 10 to 300 %). The number fields take the full range.
