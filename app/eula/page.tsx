import {redirect} from 'next/navigation';

// One licence text avoids contradictory copies across Terms and EULA routes.
export default function Eula(){redirect('/terms#software-licence')}
