/** 탭이 좁으면 제목의 뒤쪽이 잘리므로 파일 이름을 앞에 둔다. */
export function pageTitle(name: string | undefined): string {
  return name ? `${name} - mdlens` : "mdlens";
}
