import {redirect} from 'next/navigation';

// Budgets and goals were retired; subscriptions now live on their own page.
export default function PlanPage(){redirect('/subscriptions');}
