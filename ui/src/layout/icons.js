// The icons of the interface, each kept once (#305): the drawing for every name a made item can
// have (ICONS, functions.js). The app draws them as components; the lab, which has no React,
// gets the same drawings as text, made when the interface is built (iconText, vite.config.js).
import {
  BsArrowClockwise, BsArrowCounterclockwise, BsArrowLeft, BsArrowsAngleExpand, BsBook, BsBookmark, BsBoxArrowRight, BsBoxArrowUp, BsCheckSquare, BsChevronLeft, BsChevronRight, BsDash, BsDisplay,
  BsDownload, BsEye, BsFileEarmark, BsFileText, BsFolder, BsFolderPlus, BsFolderSymlink, BsGear, BsGrid, BsHouseDoor, BsInfoCircle, BsLayoutSidebar, BsLayoutSidebarInset, BsLayoutSplit,
  BsLink45Deg, BsList, BsListOl, BsListUl, BsPencil, BsPerson, BsPlug, BsPlus, BsSearch, BsSortDown, BsStar, BsTag, BsThreeDots, BsTrash, BsXLg, BsZoomIn, BsZoomOut,
} from "react-icons/bs";

export const ICON = {
  grid: BsGrid, list: BsListUl, eye: BsEye, info: BsInfoCircle, cog: BsGear, plus: BsPlus, minus: BsDash, prev: BsChevronLeft, next: BsChevronRight, up: BsBoxArrowUp, dl: BsDownload,
  back: BsArrowLeft, rotate: BsArrowClockwise, fit: BsArrowsAngleExpand, lay: BsLayoutSplit, thumbs: BsLayoutSidebar, side: BsLayoutSidebarInset, folder: BsFolder, file: BsFileEarmark,
  docs: BsFileText, move: BsFolderSymlink, edit: BsPencil, trash: BsTrash, plug: BsPlug, link: BsLink45Deg, screen: BsDisplay,
  search: BsSearch, sort: BsSortDown, home: BsHouseDoor, check: BsCheckSquare, close: BsXLg, newfolder: BsFolderPlus, zoomin: BsZoomIn, zoomout: BsZoomOut, restore: BsArrowCounterclockwise,
  logout: BsBoxArrowRight, person: BsPerson, menu: BsList, more: BsThreeDots, numbers: BsListOl, book: BsBook, bookmark: BsBookmark, star: BsStar, tag: BsTag,
};
