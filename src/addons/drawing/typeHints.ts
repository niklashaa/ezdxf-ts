// Port of upstream/src/ezdxf/addons/drawing/type_hints.py
// Copyright (c) 2020-2022, Matthew Broadway
// License: MIT License
import type { DXFGraphic } from "../../entities/dxfgfx.js";

export type LayerName = string;
export type Color = string;
export type Radians = number;
export type FilterFunc = (entity: DXFGraphic) => boolean;
