import { PaginationBar } from './PaginationBar';

type Props = {
  currentPage: number;
  pageCount: number;
  onChangePage: (page: number) => void;
};

export function WorkshopTaskPager({ currentPage, pageCount, onChangePage }: Props) {
  return (
    <PaginationBar
      page={currentPage + 1}
      totalPages={pageCount}
      onChangePage={(nextOneBased) => onChangePage(nextOneBased - 1)}
    />
  );
}
