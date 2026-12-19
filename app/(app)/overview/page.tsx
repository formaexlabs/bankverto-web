import {redirect} from 'next/navigation';

/** /dashboard is the single canonical Personal overview; this path remains only for existing links. */
export default function PersonalOverviewPage(){
  redirect('/dashboard');
}
