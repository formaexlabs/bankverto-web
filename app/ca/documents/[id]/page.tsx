import StatementDetail from '../../../statements/[id]/StatementDetail';

export default function PracticeStatement(props:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;workspaceId?:string}>}){
 return StatementDetail({...props,expectedFamily:'ca'});
}
