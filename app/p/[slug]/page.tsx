import {site} from '@/lib/db'
import {notFound} from 'next/navigation'
import Image from 'next/image'
type Params={params:Promise<{slug:string}>}
async function find({params}:Params){const {slug}=await params;const d=await site();const page=d.pages.find(p=>p.slug===slug);if(!page)notFound();return {page,d}}
export async function generateMetadata(props:Params){const {page,d}=await find(props);return {title:page.seoTitle||page.title+' — '+d.branding.brand,description:page.description}}
export default async function Page(props:Params){const {page:p,d}=await find(props);return <main className="bound subpage" style={{'--blue':d.branding.primary} as React.CSSProperties}><div><small>{p.badge}</small><h1>{p.title}</h1><p>{p.description}</p><p>{p.body}</p>{p.button&&<a className="maincta" href={p.href.startsWith('#')?'/'+p.href:p.href}>{p.button}</a>}</div>{p.showImage&&<Image width={500} height={440} src={p.image} alt="" unoptimized/>}</main>}
