import { HugeiconsIcon } from '@hugeicons/react';
import PauseData from '@hugeicons/core-free-icons/PauseIcon';
import ImageAddData from '@hugeicons/core-free-icons/ImageAdd01Icon';
import PlayData from '@hugeicons/core-free-icons/PlayIcon';
import ArrowRightData from '@hugeicons/core-free-icons/ArrowRight02Icon';
import ArrowUpData from '@hugeicons/core-free-icons/ArrowUp02Icon';
import ArrowUpRightData from '@hugeicons/core-free-icons/ArrowUpRight01Icon';
import AudioLinesData from '@hugeicons/core-free-icons/AudioWave01Icon';
import CheckData from '@hugeicons/core-free-icons/Tick02Icon';
import SunData from '@hugeicons/core-free-icons/Sun01Icon';
import MoonData from '@hugeicons/core-free-icons/Moon02Icon';
import ClipboardListData from '@hugeicons/core-free-icons/ClipboardListIcon';
import ExternalLinkData from '@hugeicons/core-free-icons/LinkSquare02Icon';
import MapPinData from '@hugeicons/core-free-icons/Location01Icon';
import MenuData from '@hugeicons/core-free-icons/Menu01Icon';
import MessagesSquareData from '@hugeicons/core-free-icons/BubbleChatIcon';
import MicData from '@hugeicons/core-free-icons/Mic01Icon';
import LanguagesData from '@hugeicons/core-free-icons/TranslationIcon';
import PhoneData from '@hugeicons/core-free-icons/CallIcon';
import PhoneOffData from '@hugeicons/core-free-icons/CallEnd01Icon';
import SearchData from '@hugeicons/core-free-icons/Search01Icon';
import XData from '@hugeicons/core-free-icons/Cancel01Icon';
import SquarePenData from '@hugeicons/core-free-icons/NoteEditIcon';
import RotateCcwData from '@hugeicons/core-free-icons/RefreshCcwIcon';
import ChevronDownData from '@hugeicons/core-free-icons/ArrowDown01Icon';
import WaterPumpData from '@hugeicons/core-free-icons/WaterPumpIcon';
import SendData from '@hugeicons/core-free-icons/Sent02Icon';
import BellData from '@hugeicons/core-free-icons/Notification01Icon';
import ArrowRightLeftData from '@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon';
import BadgeIndianRupeeData from '@hugeicons/core-free-icons/RupeeCircleIcon';
import InboxData from '@hugeicons/core-free-icons/InboxIcon';
import ViewData from '@hugeicons/core-free-icons/ViewIcon';
import ViewOffData from '@hugeicons/core-free-icons/ViewOffIcon';
import KeyRoundData from '@hugeicons/core-free-icons/Key01Icon';
import LogOutData from '@hugeicons/core-free-icons/Logout03Icon';
import RefreshCwData from '@hugeicons/core-free-icons/RefreshCwIcon';
import ShieldCheckData from '@hugeicons/core-free-icons/UserShield01Icon';
import TelegramData from '@hugeicons/core-free-icons/TelegramIcon';
import CopyData from '@hugeicons/core-free-icons/Copy01Icon';
import FileSearchData from '@hugeicons/core-free-icons/FileSearchIcon';
import UserLockData from '@hugeicons/core-free-icons/UserLock01Icon';
import ChatQuestionData from '@hugeicons/core-free-icons/ChatQuestion01Icon';
import DocumentCheckData from '@hugeicons/core-free-icons/DocumentValidationIcon';

// Import individual glyphs so the full catalog never enters the client bundle.
function glyph(icon) {
  return function CivicIcon({ size = 22, strokeWidth = 1.75, ...props }) {
    return <HugeiconsIcon icon={icon} size={size} strokeWidth={strokeWidth} aria-hidden="true" {...props}/>;
  };
}

export const View = glyph(ViewData);
export const ViewOff = glyph(ViewOffData);
export const Pause = glyph(PauseData);
export const ImageAdd = glyph(ImageAddData);
export const Play = glyph(PlayData);
export const ArrowRight = glyph(ArrowRightData);
export const ArrowUp = glyph(ArrowUpData);
export const ArrowUpRight = glyph(ArrowUpRightData);
export const AudioLines = glyph(AudioLinesData);
export const Check = glyph(CheckData);
export const Moon = glyph(MoonData);
export const Sun = glyph(SunData);
export const ClipboardList = glyph(ClipboardListData);
export const ExternalLink = glyph(ExternalLinkData);
export const MapPin = glyph(MapPinData);
export const Menu = glyph(MenuData);
export const MessagesSquare = glyph(MessagesSquareData);
export const Mic = glyph(MicData);
export const Languages = glyph(LanguagesData);
export const Phone = glyph(PhoneData);
export const PhoneOff = glyph(PhoneOffData);
export const Search = glyph(SearchData);
export const X = glyph(XData);
export const SquarePen = glyph(SquarePenData);
export const RotateCcw = glyph(RotateCcwData);
export const ChevronDown = glyph(ChevronDownData);
export const WaterPump = glyph(WaterPumpData);
export const Send = glyph(SendData);
export const Bell = glyph(BellData);
export const ArrowRightLeft = glyph(ArrowRightLeftData);
export const BadgeIndianRupee = glyph(BadgeIndianRupeeData);
export const Inbox = glyph(InboxData);
export const KeyRound = glyph(KeyRoundData);
export const LogOut = glyph(LogOutData);
export const RefreshCw = glyph(RefreshCwData);
export const ShieldCheck = glyph(ShieldCheckData);
export const Telegram = glyph(TelegramData);
export const Copy = glyph(CopyData);
export const FileSearch = glyph(FileSearchData);
export const UserLock = glyph(UserLockData);
export const ChatQuestion = glyph(ChatQuestionData);
export const DocumentCheck = glyph(DocumentCheckData);

export function IconSwap({ active, first: First, second: Second, size = 18 }) {
  return <span className="icon-swap" data-active={active} aria-hidden="true">
    <First size={size}/><Second size={size}/>
  </span>;
}
