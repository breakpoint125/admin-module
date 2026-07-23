import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { isValidIndianPhone } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Search, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const POST_TYPES = [
  { key: "update", label: "Update" },
  { key: "tournament", label: "Tournament" },
  { key: "news", label: "News" },
  { key: "game", label: "New Game" },
];

const postTypeLabel = (key) => POST_TYPES.find((t) => t.key === key)?.label || key;

function AddMemberDialog({ open, onOpenChange, onAdded }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    if (open) setForm({ name: "", phone: "", email: "" });
  }, [open]);

  const lookup = async () => {
    if (!isValidIndianPhone(form.phone)) {
      toast.error("Enter a valid phone number first");
      return;
    }
    setLooking(true);
    try {
      const { data } = await api.get(`/customers/${form.phone}`);
      setForm((f) => ({ ...f, name: data.name || f.name, email: data.email || f.email }));
      toast.success("Found matching customer — prefilled");
    } catch {
      toast.error("No customer found with that phone number");
    } finally {
      setLooking(false);
    }
  };

  const phoneValid = isValidIndianPhone(form.phone);
  const canSubmit = form.name.trim() && phoneValid && form.email.trim();

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    try {
      await api.post("/community/members", form);
      toast.success("Member added");
      onAdded();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to add member");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">Add Community Member</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="text-[#94A3B8]">Mobile Number</Label>
            <div className="flex gap-2">
              <Input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="98765 43210"
                data-testid="member-phone"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              />
              <Button
                type="button"
                variant="outline"
                onClick={lookup}
                disabled={looking || !phoneValid}
                data-testid="member-lookup"
                className="border-[#1F1F2E] bg-transparent text-white hover:bg-[#0A0A0E] shrink-0"
              >
                <Search className="w-3.5 h-3.5 mr-1.5" /> Look up
              </Button>
            </div>
            {form.phone.length > 0 && !phoneValid && (
              <p className="text-xs text-[#EF4444] mt-1">
                Enter a valid 10-digit Indian mobile number
              </p>
            )}
          </div>
          <div>
            <Label className="text-[#94A3B8]">Name</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              data-testid="member-name"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Email</Label>
            <Input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              data-testid="member-email"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="member-submit"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30"
            >
              Add Member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddPostDialog({ open, onOpenChange, onAdded }) {
  const [form, setForm] = useState({ title: "", body: "", post_type: "update" });

  useEffect(() => {
    if (open) setForm({ title: "", body: "", post_type: "update" });
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/community/posts", form);
      toast.success("Post broadcast queued");
      onAdded();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to create post");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">New Community Post</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="text-[#94A3B8]">Type</Label>
            <Select value={form.post_type} onValueChange={(v) => setForm({ ...form, post_type: v })}>
              <SelectTrigger data-testid="post-type" className="bg-[#0A0A0E] border-[#1F1F2E]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                {POST_TYPES.map((t) => (
                  <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Title</Label>
            <Input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              data-testid="post-title"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Message</Label>
            <Textarea
              required
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              data-testid="post-body"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              data-testid="post-submit"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]"
            >
              Post & Broadcast
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Community() {
  const [tab, setTab] = useState("members");
  const [members, setMembers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addPostOpen, setAddPostOpen] = useState(false);

  const loadMembers = () => api.get("/community/members").then((r) => setMembers(r.data));
  const loadPosts = () => api.get("/community/posts").then((r) => setPosts(r.data));

  useEffect(() => {
    loadMembers();
    loadPosts();
  }, []);

  const removeMember = async (id) => {
    if (!confirm("Remove this member from the community?")) return;
    await api.delete(`/community/members/${id}`);
    toast.success("Member removed");
    loadMembers();
  };

  const removePost = async (id) => {
    if (!confirm("Delete this post?")) return;
    await api.delete(`/community/posts/${id}`);
    toast.success("Post deleted");
    loadPosts();
  };

  return (
    <div className="space-y-6" data-testid="community-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">
            Community
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
            Community
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Broadcast updates, tournaments, and news to your regulars.
          </p>
        </div>
        <Button
          onClick={() => (tab === "members" ? setAddMemberOpen(true) : setAddPostOpen(true))}
          data-testid="community-add-btn"
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] w-full sm:w-auto"
        >
          <Plus className="w-4 h-4 mr-2" /> {tab === "members" ? "Add Member" : "New Post"}
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-[#14141A] border border-[#1F1F2E] w-full sm:w-auto overflow-x-auto justify-start">
          <TabsTrigger
            value="members"
            data-testid="community-tab-members"
            className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
          >
            Members
          </TabsTrigger>
          <TabsTrigger
            value="posts"
            data-testid="community-tab-posts"
            className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
          >
            Posts
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "members" && (
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="text-[11px] uppercase tracking-widest text-[#94A3B8] border-b border-[#1F1F2E]">
              <tr>
                <th className="text-left px-6 py-3">Name</th>
                <th className="text-left px-6 py-3">Phone</th>
                <th className="text-left px-6 py-3">Email</th>
                <th className="text-left px-6 py-3">Joined</th>
                <th className="text-right px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {members.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[#94A3B8]">
                    No members yet
                  </td>
                </tr>
              )}
              {members.map((m) => (
                <tr
                  key={m.id}
                  data-testid={`community-member-${m.id}`}
                  className="border-b border-[#1F1F2E] last:border-0 hover:bg-[#0A0A0E]/40"
                >
                  <td className="px-6 py-3">{m.name}</td>
                  <td className="px-6 py-3 text-[#94A3B8]">{m.phone}</td>
                  <td className="px-6 py-3 text-[#94A3B8]">{m.email}</td>
                  <td className="px-6 py-3 text-[#94A3B8]">
                    {format(new Date(m.joined_at), "dd MMM yyyy")}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <button
                      onClick={() => removeMember(m.id)}
                      data-testid={`remove-member-${m.id}`}
                      className="text-[#94A3B8] hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "posts" && (
        <div className="space-y-3">
          {posts.length === 0 && (
            <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-12 text-center text-[#94A3B8]">
              No posts yet
            </div>
          )}
          {posts.map((p) => (
            <div
              key={p.id}
              data-testid={`community-post-${p.id}`}
              className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="border-0 bg-[#EAB308]/15 text-[#EAB308]">
                    {postTypeLabel(p.post_type)}
                  </Badge>
                  <span className="font-medium">{p.title}</span>
                </div>
                <button
                  onClick={() => removePost(p.id)}
                  data-testid={`remove-post-${p.id}`}
                  className="text-[#94A3B8] hover:text-[#EF4444]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#94A3B8] whitespace-pre-wrap">{p.body}</p>
              <div className="flex items-center justify-between text-xs text-[#94A3B8] pt-2 border-t border-[#1F1F2E]">
                <span className="flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" />
                  Would notify {p.recipients_count} member
                  {p.recipients_count === 1 ? "" : "s"} via Email & WhatsApp — delivery isn't configured yet.
                </span>
                <span>{format(new Date(p.created_at), "dd MMM yyyy, h:mm a")}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <AddMemberDialog open={addMemberOpen} onOpenChange={setAddMemberOpen} onAdded={loadMembers} />
      <AddPostDialog open={addPostOpen} onOpenChange={setAddPostOpen} onAdded={loadPosts} />
    </div>
  );
}
