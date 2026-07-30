import type { Vec2, Vec3 } from "../math/index.js";
export declare enum Command {
    LINE_TO = 1,// (LINE_TO, end vertex)
    CURVE3_TO = 2,// (CURVE3_TO, end vertex, ctrl) quadratic bezier
    CURVE4_TO = 3,// (CURVE4_TO, end vertex, ctrl1, ctrl2) cubic bezier
    MOVE_TO = 4
}
export declare class LineTo {
    readonly end: Vec2 | Vec3;
    constructor(end: Vec2 | Vec3);
    get type(): Command;
}
export declare class MoveTo {
    readonly end: Vec2 | Vec3;
    constructor(end: Vec2 | Vec3);
    get type(): Command;
}
export declare class Curve3To {
    readonly end: Vec2 | Vec3;
    readonly ctrl: Vec2 | Vec3;
    constructor(end: Vec2 | Vec3, ctrl: Vec2 | Vec3);
    get type(): Command;
}
export declare class Curve4To {
    readonly end: Vec2 | Vec3;
    readonly ctrl1: Vec2 | Vec3;
    readonly ctrl2: Vec2 | Vec3;
    constructor(end: Vec2 | Vec3, ctrl1: Vec2 | Vec3, ctrl2: Vec2 | Vec3);
    get type(): Command;
}
export declare const AnyCurve: readonly [Command.CURVE3_TO, Command.CURVE4_TO];
export type PathElement = LineTo | Curve3To | Curve4To | MoveTo;
