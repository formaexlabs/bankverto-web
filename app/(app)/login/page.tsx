import AuthForm from '../../components/AuthForm';
export default async function Login({searchParams}:{searchParams:Promise<{next?:string;error?:string}>}){const {next,error}=await searchParams;return <AuthForm mode="login" next={next} linkError={error}/>}
