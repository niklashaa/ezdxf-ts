import type { DXFGraphic } from "../../entities/dxfgfx.js";
export type LayerName = string;
export type Color = string;
export type Radians = number;
export type FilterFunc = (entity: DXFGraphic) => boolean;
