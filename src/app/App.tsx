import { BookOpen, ChevronLeft, FolderHeart, Search, ShoppingBasket } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { createHashRouter, Link, NavLink, Outlet, RouterProvider, useLocation, useRouteError } from 'react-router'
import { Overlays, useNow } from '../components/ui'
import { progress, type Session } from '../domain/planning/session'
import { timerView } from '../domain/planning/timers'
import { formatClock } from '../domain/recipe/time'
import { LibraryPage } from '../features/library/LibraryPage'
import { RecipePage } from '../features/recipes/RecipePage'
import { rememberPage, useGoBack } from './back'
import { SessionProvider, useSession } from './SessionContext'

const SearchPage = lazy(() => import('../features/library/SearchPage').then((m) => ({ default: m.SearchPage })))
const CollectionsPage = lazy(() => import('../features/collections/CollectionsPage').then((m) => ({ default: m.CollectionsPage })))
const CollectionPage = lazy(() => import('../features/collections/CollectionsPage').then((m) => ({ default: m.CollectionPage })))
const ShoppingPage = lazy(() => import('../features/shopping/ShoppingPage').then((m) => ({ default: m.ShoppingPage })))
const ImportPage = lazy(() => import('../features/import-export/ImportPage').then((m) => ({ default: m.ImportPage })))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const EditPage = lazy(() => import('../features/recipes/EditPage').then((m) => ({ default: m.EditPage })))
const ImagesPage = lazy(() => import('../features/recipes/ImagesPage').then((m) => ({ default: m.ImagesPage })))
const StartPage = lazy(() => import('../features/cooking/StartPage').then((m) => ({ default: m.StartPage })))
const CookingPage = lazy(() => import('../features/cooking/CookingPage').then((m) => ({ default: m.CookingPage })))

const NAV = [
  { to: '/', label: 'Recept', icon: BookOpen },
  { to: '/sok', label: 'Sök', icon: Search },
  { to: '/samlingar', label: 'Samlingar', icon: FolderHeart },
  { to: '/inkop', label: 'Inköp', icon: ShoppingBasket },
]

function SessionBar({ session }: { session: Session }) {
  const now = useNow()
  const p = progress(session)
  return (
    <aside className="session-bar" aria-label="Pågående matlagning">
      <Link to="/laga">
        <span className="grow">
          <strong>Återuppta matlagning</strong>
          <br />
          <span className="small">{session.recipe.titleSv}, {p.done} av {p.total} klara</span>
        </span>
        <span className="timers num">
          {session.timers.slice(0, 3).map((t) => {
            const v = timerView(t, now)
            return v.phase === 'running' || v.phase === 'paused' ? (
              <span key={t.id}>{v.phase === 'paused' ? 'Paus ' : ''}{formatClock(v.remainingSec)}</span>
            ) : (
              <span key={t.id} className="due">Kontrollera</span>
            )
          })}
        </span>
      </Link>
    </aside>
  )
}

function TopBar({ pathname }: { pathname: string }) {
  const back = useGoBack()
  return (
    <div className="topbar">
      <button className="back" onClick={() => back(pathname)}><ChevronLeft size={26} aria-hidden />Tillbaka</button>
    </div>
  )
}

function Layout() {
  const { pathname } = useLocation()
  const { session } = useSession()
  const cooking = pathname === '/laga'
  // Startsidan är överst. Matlagningsvyn har sin egen tillbakaknapp.
  const withBack = pathname !== '/' && !cooking
  useEffect(() => { rememberPage(pathname); window.scrollTo(0, 0) }, [pathname])
  return (
    <div className={`app ${cooking ? 'cooking' : ''} ${session && !cooking ? 'has-session' : ''} ${withBack ? 'with-back' : ''}`}>
      {withBack && <TopBar pathname={pathname} />}
      <main>
        <Suspense fallback={<div className="page" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      {session && !cooking && <SessionBar session={session} />}
      {!cooking && (
        <nav className="nav" aria-label="Huvudmeny">
          <ul>
            {NAV.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} end={to === '/'}><Icon size={22} aria-hidden />{label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <Overlays />
    </div>
  )
}

function ErrorPage() {
  const e = useRouteError()
  const missing = (e as { status?: number } | null)?.status === 404
  if (!missing) console.error(e)
  return (
    <div className="page narrow">
      <h1>{missing ? 'Sidan finns inte' : 'Något gick fel'}</h1>
      <p>{missing ? 'Länken leder inte till något i appen.' : 'Sidan kunde inte visas. Dina recept är kvar på enheten.'}</p>
      <div className="row">
        <a className="btn primary" href="#/">Till recepten</a>
        <button className="btn" onClick={() => location.reload()}>Ladda om</button>
      </div>
    </div>
  )
}

const router = createHashRouter([
  {
    element: <SessionProvider><Layout /></SessionProvider>,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <LibraryPage /> },
      { path: '/sok', element: <SearchPage /> },
      { path: '/samlingar', element: <CollectionsPage /> },
      { path: '/samlingar/:id', element: <CollectionPage /> },
      { path: '/inkop', element: <ShoppingPage /> },
      { path: '/importera', element: <ImportPage /> },
      { path: '/installningar', element: <SettingsPage /> },
      { path: '/recept/:id', element: <RecipePage /> },
      { path: '/recept/:id/redigera', element: <EditPage /> },
      { path: '/recept/:id/bilder', element: <ImagesPage /> },
      { path: '/recept/:id/starta', element: <StartPage /> },
      { path: '/laga', element: <CookingPage /> },
    ],
  },
])

export const App = () => <RouterProvider router={router} />
