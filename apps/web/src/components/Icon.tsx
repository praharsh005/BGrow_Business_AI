import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Bot,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudDownload,
  Coffee,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Flame,
  History,
  IndianRupee,
  Landmark,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Maximize2,
  Menu,
  MessageCircleHeart,
  Minimize2,
  Moon,
  PackageCheck,
  Percent,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Sun,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User as UserIcon,
  UsersRound,
  Wallet,
  X,
  Zap,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  activity: Activity,
  "alert-triangle": AlertTriangle,
  "arrow-up": ArrowUp,
  bot: Bot,
  "brain-circuit": BrainCircuit,
  check: Check,
  "check-circle": CheckCircle2,
  "check-circle-2": CheckCircle2,
  "chevron-right": ChevronRight,
  clock: Clock,
  "cloud-download": CloudDownload,
  coffee: Coffee,
  download: Download,
  eye: Eye,
  "eye-off": EyeOff,
  "file-check-2": FileCheck2,
  flame: Flame,
  history: History,
  "indian-rupee": IndianRupee,
  landmark: Landmark,
  layers: Layers,
  "layout-dashboard": LayoutDashboard,
  "loader-2": Loader2,
  lock: Lock,
  "log-out": LogOut,
  mail: Mail,
  "map-pin": MapPin,
  "maximize-2": Maximize2,
  menu: Menu,
  "message-circle-heart": MessageCircleHeart,
  "minimize-2": Minimize2,
  moon: Moon,
  "package-check": PackageCheck,
  percent: Percent,
  plus: Plus,
  radio: Radio,
  "refresh-cw": RefreshCw,
  "rotate-ccw": RotateCcw,
  search: Search,
  send: Send,
  shirt: Shirt,
  "shopping-bag": ShoppingBag,
  "shopping-cart": ShoppingCart,
  "sliders-horizontal": SlidersHorizontal,
  sparkles: Sparkles,
  star: Star,
  store: Store,
  sun: Sun,
  tag: Tag,
  "trash-2": Trash2,
  "trending-up": TrendingUp,
  upload: Upload,
  user: UserIcon,
  "users-round": UsersRound,
  wallet: Wallet,
  x: X,
  zap: Zap,
};

interface IconProps {
  name: string;
  className?: string;
}

export function Icon({ name, className = "w-4 h-4" }: IconProps) {
  const Component = ICONS[name] || Sparkles;
  return <Component className={className} aria-hidden="true" />;
}

export function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} aria-hidden="true" />;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-brand text-white flex items-center justify-center shadow-brand-sm">
        <Flame className="w-4 h-4" />
      </div>
      {!compact && (
        <span className="font-display font-extrabold text-lg tracking-tight text-zinc-900 dark:text-white">
          B<span className="text-brand">Grow</span>
        </span>
      )}
    </div>
  );
}
