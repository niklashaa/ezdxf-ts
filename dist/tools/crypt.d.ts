/** Decode the Standard ACIS Text (SAT) format "encrypted" by AutoCAD. */
export declare function decode(textLines: Iterable<string>): IterableIterator<string>;
/** Encode the Standard ACIS Text (SAT) format by AutoCAD "encryption" algorithm. */
export declare function encode(textLines: Iterable<string>): IterableIterator<string>;
