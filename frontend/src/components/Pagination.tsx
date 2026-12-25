import type { Texts } from '../texts'

type Props = {
  currentPage: number
  totalPages: number
  onPageChange: (newPage: number) => void
  texts: Texts
}

const Pagination = ({ currentPage, totalPages, onPageChange, texts }: Props) => {
  return (
    <nav className="pagination" aria-label={texts.pagination}>
      <button
        type="button"
        className="secondary"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
      >
        {texts.previous}
      </button>
      <span>
        {texts.page} {currentPage} {texts.of} {totalPages}
      </span>
      <button
        type="button"
        className="secondary"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
      >
        {texts.next}
      </button>
    </nav>
  )
}

export default Pagination
