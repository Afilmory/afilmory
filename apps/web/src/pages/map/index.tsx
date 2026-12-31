import { Navigate, useLocation } from 'react-router'

/** The map is now the ∞ scale of the home gallery. `/map` stays as an alias because Universal Links use it. */
export const Component = () => {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  params.set('scale', 'map')
  return <Navigate to={`/?${params.toString()}`} replace />
}
