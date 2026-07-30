// PORT: Python NamedTuples LineTo/MoveTo/Curve3To/Curve4To become small classes
// with a `type` getter. Path always stores Vec3, so `end`/`ctrl` are Vec3 here
// even though upstream annotates them as `Vec2 | Vec3`.
export var Command;
(function (Command) {
    Command[Command["LINE_TO"] = 1] = "LINE_TO";
    Command[Command["CURVE3_TO"] = 2] = "CURVE3_TO";
    Command[Command["CURVE4_TO"] = 3] = "CURVE4_TO";
    Command[Command["MOVE_TO"] = 4] = "MOVE_TO";
})(Command || (Command = {}));
export class LineTo {
    end;
    constructor(end) {
        this.end = end;
    }
    get type() {
        return Command.LINE_TO;
    }
}
export class MoveTo {
    end;
    constructor(end) {
        this.end = end;
    }
    get type() {
        return Command.MOVE_TO;
    }
}
export class Curve3To {
    end;
    ctrl;
    constructor(end, ctrl) {
        this.end = end;
        this.ctrl = ctrl;
    }
    get type() {
        return Command.CURVE3_TO;
    }
}
export class Curve4To {
    end;
    ctrl1;
    ctrl2;
    constructor(end, ctrl1, ctrl2) {
        this.end = end;
        this.ctrl1 = ctrl1;
        this.ctrl2 = ctrl2;
    }
    get type() {
        return Command.CURVE4_TO;
    }
}
export const AnyCurve = [Command.CURVE3_TO, Command.CURVE4_TO];
