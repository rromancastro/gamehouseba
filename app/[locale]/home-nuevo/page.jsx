import '../sass/pages/homeRedesign.scss';
import {Navbar} from '../components/Navbar';
import {HomeRedesign} from '../sections/homeRedesign/HomeRedesign';

export async function generateMetadata({params}) {
  const {locale} = await params;
  return {
    title: locale === 'en' ? 'Game House · New home preview' : 'Game House · Vista previa del nuevo home',
    robots: {index: false, follow: false},
  };
}

export default function NewHomePreview() {
  return <><Navbar /><HomeRedesign /></>;
}
