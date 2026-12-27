import './RootError.css'
import type { ErrorProps } from 'fyrqo'
import { ErrorPage, errorHead } from '#lib/components/ErrorPage.tsx'

export const head = errorHead

export default function NotFound(props: ErrorProps) {
  return <ErrorPage status={props.status} message={props.message} />
}
