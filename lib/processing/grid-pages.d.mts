import type {RawGrid} from './native-import';
export type GridPage={kind:RawGrid['kind'];startRecord:number;records:RawGrid['records'];firstRecords:RawGrid['records'];previousRecords:RawGrid['records'];nextRecords:RawGrid['records']};
export function gridPages(grid:RawGrid,maxPages?:number):{pageNumber:number;pageCount:number;grid:GridPage}[];
