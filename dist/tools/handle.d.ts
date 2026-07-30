export declare const START_HANDLE = "1";
export declare class HandleGenerator {
    protected _handle: bigint;
    constructor(startValue?: string);
    /** Alias for the constructor body (`reset = __init__` upstream). */
    reset(startValue?: string): void;
    toString(): string;
    next(): string;
    copy(): HandleGenerator;
}
export declare class UnderlayKeyGenerator extends HandleGenerator {
    toString(): string;
}
interface SafeHandleDoc {
    entitydb: {
        has(handle: string): boolean;
    };
}
export declare function safeHandle(handle: string | null | undefined, doc?: SafeHandleDoc | null): string;
export {};
