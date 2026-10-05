import StatementDetail from './StatementDetail';
export default function StatementPage(props:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){return StatementDetail({...props,expectedFamily:'personal'})}
