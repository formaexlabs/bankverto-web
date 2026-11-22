import PersonalFinanceTopic from '../PersonalFinanceTopic';
import {subscriptionTracker as topic} from '@/lib/personal-finance-topics';
import {publicPageMetadata} from '@/lib/seo';

export const metadata = publicPageMetadata({
 path: topic.path,
 title: topic.title + ' | Bankverto',
 description: topic.description,
});

export default function Page() {
 return <PersonalFinanceTopic topic={topic}/>;
}
