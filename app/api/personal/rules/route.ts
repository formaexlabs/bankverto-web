// Reuse CA-validated rule handlers; authorization is selected by the exact route.
// The Personal route always resolves the authenticated owner's personal workspace.
export {GET,POST,PATCH,DELETE} from '../../ca/rules/route';
