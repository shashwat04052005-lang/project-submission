import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'GapFinder AI — Know your gaps. Own your progress.',description:'A source-grounded study workspace that diagnoses learning gaps and builds your revision plan.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
