export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_subscriptions: {
        Row: {
          billing_cycle: string
          expires_at: string | null
          started_at: string
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        Insert: {
          billing_cycle?: string
          expires_at?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_cycle?: string
          expires_at?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        Insert: {
          comment_id: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          comment_id?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          depth: number
          hidden_at: string | null
          id: string
          parent_id: string | null
          ping_id: string
          root_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          ping_id: string
          root_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          ping_id?: string
          root_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          hidden_at: string | null
          is_archived: boolean
          is_muted: boolean
          joined_at: string
          last_read_at: string
          role: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          hidden_at?: string | null
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          hidden_at?: string | null
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          id: string
          media_url: string | null
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          last_message_at: string
          last_message_preview: string | null
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string
          id: string
          reference_id: string | null
          source: string
          tx_type: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string
          id?: string
          reference_id?: string | null
          source: string
          tx_type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          id?: string
          reference_id?: string | null
          source?: string
          tx_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dot_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_wallets: {
        Row: {
          balance: number
          created_at: string
          last_checkin_at: string | null
          lifetime_earned: number
          lifetime_spent: number
          streak_days: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          last_checkin_at?: string | null
          lifetime_earned?: number
          lifetime_spent?: number
          streak_days?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          last_checkin_at?: string | null
          lifetime_earned?: number
          lifetime_spent?: number
          streak_days?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dot_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      highlight_items: {
        Row: {
          created_at: string
          display_order: number
          highlight_id: string
          id: string
          moment_id: string
        }
        Insert: {
          created_at?: string
          display_order?: number
          highlight_id: string
          id?: string
          moment_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          highlight_id?: string
          id?: string
          moment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlight_items_highlight_id_fkey"
            columns: ["highlight_id"]
            isOneToOne: false
            referencedRelation: "highlights"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "highlight_items_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
        ]
      }
      highlights: {
        Row: {
          cover_url: string | null
          created_at: string
          display_order: number
          id: string
          is_private: boolean
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cover_url?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_private?: boolean
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_private?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_broadcast_reads: {
        Row: {
          broadcast_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          broadcast_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          broadcast_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_broadcast_reads_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "hub_broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcast_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_broadcasts: {
        Row: {
          author_id: string
          broadcast_type: string
          content: string
          created_at: string
          delivery_count: number
          forum_id: string | null
          hub_id: string
          id: string
          is_pinned: boolean
          is_urgent: boolean
          media_urls: string[]
          published_at: string | null
          read_count: number
          scheduled_for: string | null
          target_audience: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          broadcast_type?: string
          content: string
          created_at?: string
          delivery_count?: number
          forum_id?: string | null
          hub_id: string
          id?: string
          is_pinned?: boolean
          is_urgent?: boolean
          media_urls?: string[]
          published_at?: string | null
          read_count?: number
          scheduled_for?: string | null
          target_audience?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          broadcast_type?: string
          content?: string
          created_at?: string
          delivery_count?: number
          forum_id?: string | null
          hub_id?: string
          id?: string
          is_pinned?: boolean
          is_urgent?: boolean
          media_urls?: string[]
          published_at?: string | null
          read_count?: number
          scheduled_for?: string | null
          target_audience?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_broadcasts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcasts_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcasts_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_forum_members: {
        Row: {
          can_publish: boolean
          created_at: string
          forum_id: string
          notifications_enabled: boolean
          role: string
          user_id: string
        }
        Insert: {
          can_publish?: boolean
          created_at?: string
          forum_id: string
          notifications_enabled?: boolean
          role?: string
          user_id: string
        }
        Update: {
          can_publish?: boolean
          created_at?: string
          forum_id?: string
          notifications_enabled?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_forum_members_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forum_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_forums: {
        Row: {
          access_level: string
          allow_member_posts: boolean
          created_at: string
          created_by: string | null
          description: string
          forum_type: string
          hub_id: string
          id: string
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          access_level?: string
          allow_member_posts?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          forum_type?: string
          hub_id: string
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          access_level?: string
          allow_member_posts?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          forum_type?: string
          hub_id?: string
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_forums_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forums_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_invites: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          hub_id: string
          id: string
          max_uses: number | null
          revoked_at: string | null
          token: string
          uses: number
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          hub_id: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          hub_id?: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "hub_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_invites_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_members: {
        Row: {
          can_broadcast: boolean
          hub_id: string
          invited_by: string | null
          joined_at: string
          notifications_enabled: boolean
          role: string
          status: string
          user_id: string
        }
        Insert: {
          can_broadcast?: boolean
          hub_id: string
          invited_by?: string | null
          joined_at?: string
          notifications_enabled?: boolean
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          can_broadcast?: boolean
          hub_id?: string
          invited_by?: string | null
          joined_at?: string
          notifications_enabled?: boolean
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_members_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_message_reactions: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reaction: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reaction: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_messages: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          hub_id: string
          id: string
          is_system: boolean
          media_url: string | null
          reactions: Json
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          hub_id: string
          id?: string
          is_system?: boolean
          media_url?: string | null
          reactions?: Json
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          hub_id?: string
          id?: string
          is_system?: boolean
          media_url?: string | null
          reactions?: Json
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_messages_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_pings: {
        Row: {
          added_by: string
          created_at: string
          hub_id: string
          intent: string | null
          is_pinned: boolean
          ping_id: string
          removed_at: string | null
        }
        Insert: {
          added_by: string
          created_at?: string
          hub_id: string
          intent?: string | null
          is_pinned?: boolean
          ping_id: string
          removed_at?: string | null
        }
        Update: {
          added_by?: string
          created_at?: string
          hub_id?: string
          intent?: string | null
          is_pinned?: boolean
          ping_id?: string
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hub_pings_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_pings_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_pings_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      hubs: {
        Row: {
          access: string
          allow_member_broadcasts: boolean
          category: string
          created_at: string
          description: string
          hidden_at: string | null
          id: string
          member_count: number
          member_limit: number
          name: string
          owner_id: string
          ping_count: number
          resources: Json
          rules: string
          slug: string
          tagline: string
          updated_at: string
          verification_status: string
          verified: boolean
        }
        Insert: {
          access?: string
          allow_member_broadcasts?: boolean
          category?: string
          created_at?: string
          description?: string
          hidden_at?: string | null
          id?: string
          member_count?: number
          member_limit?: number
          name: string
          owner_id: string
          ping_count?: number
          resources?: Json
          rules?: string
          slug: string
          tagline?: string
          updated_at?: string
          verification_status?: string
          verified?: boolean
        }
        Update: {
          access?: string
          allow_member_broadcasts?: boolean
          category?: string
          created_at?: string
          description?: string
          hidden_at?: string | null
          id?: string
          member_count?: number
          member_limit?: number
          name?: string
          owner_id?: string
          ping_count?: number
          resources?: Json
          rules?: string
          slug?: string
          tagline?: string
          updated_at?: string
          verification_status?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "hubs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          ping_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ping_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          reason: string
          target_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          reason: string
          target_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          reason?: string
          target_id?: string
        }
        Relationships: []
      }
      moment_likes: {
        Row: {
          created_at: string
          id: string
          moment_id: string
          reaction: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          moment_id: string
          reaction?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          moment_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_likes_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_repings: {
        Row: {
          audience: string
          caption: string | null
          created_at: string
          id: string
          moment_id: string
          user_id: string
        }
        Insert: {
          audience?: string
          caption?: string | null
          created_at?: string
          id?: string
          moment_id: string
          user_id: string
        }
        Update: {
          audience?: string
          caption?: string | null
          created_at?: string
          id?: string
          moment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_repings_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_repings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_replies: {
        Row: {
          created_at: string
          id: string
          message: string
          moment_id: string
          recipient_id: string
          sender_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          moment_id: string
          recipient_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          moment_id?: string
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_replies_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_replies_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_replies_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_views: {
        Row: {
          id: string
          moment_id: string
          viewed_at: string
          viewer_id: string
        }
        Insert: {
          id?: string
          moment_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          id?: string
          moment_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_views_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moments: {
        Row: {
          allow_comments: boolean
          allow_repings: boolean
          allow_sharing: boolean
          audience: string
          author_id: string
          caption: string | null
          created_at: string
          deleted_at: string | null
          duration: number
          expires_at: string
          forum_id: string | null
          hub_id: string | null
          id: string
          is_archived: boolean
          is_discoverable: boolean
          like_count: number
          location: string | null
          media_type: string
          media_url: string
          mentions: Json | null
          overlay_text: string | null
          ping_id: string | null
          project_name: string | null
          reping_count: number
          reply_count: number
          stickers: Json | null
          updated_at: string
          view_count: number
        }
        Insert: {
          allow_comments?: boolean
          allow_repings?: boolean
          allow_sharing?: boolean
          audience?: string
          author_id: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          duration?: number
          expires_at?: string
          forum_id?: string | null
          hub_id?: string | null
          id?: string
          is_archived?: boolean
          is_discoverable?: boolean
          like_count?: number
          location?: string | null
          media_type?: string
          media_url: string
          mentions?: Json | null
          overlay_text?: string | null
          ping_id?: string | null
          project_name?: string | null
          reping_count?: number
          reply_count?: number
          stickers?: Json | null
          updated_at?: string
          view_count?: number
        }
        Update: {
          allow_comments?: boolean
          allow_repings?: boolean
          allow_sharing?: boolean
          audience?: string
          author_id?: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          duration?: number
          expires_at?: string
          forum_id?: string | null
          hub_id?: string | null
          id?: string
          is_archived?: boolean
          is_discoverable?: boolean
          like_count?: number
          location?: string | null
          media_type?: string
          media_url?: string
          mentions?: Json | null
          overlay_text?: string | null
          ping_id?: string | null
          project_name?: string | null
          reping_count?: number
          reply_count?: number
          stickers?: Json | null
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "moments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          comment_id: string
          created_at: string
          id: string
          kind: string
          ping_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          comment_id: string
          created_at?: string
          id?: string
          kind: string
          ping_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          comment_id?: string
          created_at?: string
          id?: string
          kind?: string
          ping_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_read_receipts: {
        Row: {
          delivered_at: string
          hub_id: string
          last_interacted_at: string
          message_id: string
          read_at: string | null
          recipient_id: string
        }
        Insert: {
          delivered_at?: string
          hub_id: string
          last_interacted_at?: string
          message_id: string
          read_at?: string | null
          recipient_id: string
        }
        Update: {
          delivered_at?: string
          hub_id?: string
          last_interacted_at?: string
          message_id?: string
          read_at?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_read_receipts_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_read_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_read_receipts_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pings: {
        Row: {
          category: string
          content: string
          created_at: string
          cta_label: string | null
          cta_url: string | null
          desired_outcome: string | null
          headline: string | null
          hidden_at: string | null
          id: string
          image_url: string | null
          media_urls: string[] | null
          needs: string[] | null
          offers: string[] | null
          skills: string[] | null
          source_comment_id: string | null
          source_ping_id: string | null
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          category?: string
          content: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          desired_outcome?: string | null
          headline?: string | null
          hidden_at?: string | null
          id?: string
          image_url?: string | null
          media_urls?: string[] | null
          needs?: string[] | null
          offers?: string[] | null
          skills?: string[] | null
          source_comment_id?: string | null
          source_ping_id?: string | null
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          desired_outcome?: string | null
          headline?: string | null
          hidden_at?: string | null
          id?: string
          image_url?: string | null
          media_urls?: string[] | null
          needs?: string[] | null
          offers?: string[] | null
          skills?: string[] | null
          source_comment_id?: string | null
          source_ping_id?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "pings_source_comment_id_fkey"
            columns: ["source_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pings_source_ping_id_fkey"
            columns: ["source_ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      private_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          id: string
          media_type: string | null
          media_url: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_type?: string | null
          media_url?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_type?: string | null
          media_url?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "private_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_connections: {
        Row: {
          created_at: string
          handle: string
          id: string
          is_primary: boolean
          is_public: boolean
          platform: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          handle: string
          id?: string
          is_primary?: boolean
          is_public?: boolean
          platform: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          handle?: string
          id?: string
          is_primary?: boolean
          is_public?: boolean
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          resolved_at: string | null
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_user_id: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          created_at: string
          display_name: string
          id: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string
          created_at?: string
          display_name?: string
          id: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          created_at?: string
          display_name?: string
          id?: string
          username?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          ping_id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          ping_id: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          ping_id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_pings: {
        Row: {
          created_at: string
          ping_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ping_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_pings_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_followers: {
        Row: {
          created_at: string
          notifications_enabled: boolean
          signal_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          notifications_enabled?: boolean
          signal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          notifications_enabled?: boolean
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_followers_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_followers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_posts: {
        Row: {
          author_id: string
          category: string
          content: string
          created_at: string
          id: string
          is_urgent: boolean
          media_urls: Json
          read_count: number
          signal_id: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          category?: string
          content: string
          created_at?: string
          id?: string
          is_urgent?: boolean
          media_urls?: Json
          read_count?: number
          signal_id: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string
          content?: string
          created_at?: string
          id?: string
          is_urgent?: boolean
          media_urls?: Json
          read_count?: number
          signal_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_posts_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_publishers: {
        Row: {
          assigned_by: string | null
          created_at: string
          role: string
          signal_id: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          signal_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_publishers_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_publishers_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_publishers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_reads: {
        Row: {
          post_id: string
          read_at: string
          signal_id: string
          user_id: string
        }
        Insert: {
          post_id: string
          read_at?: string
          signal_id: string
          user_id: string
        }
        Update: {
          post_id?: string
          read_at?: string
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_reads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "signal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_reads_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          avatar_url: string | null
          cover_url: string | null
          created_at: string
          created_by: string
          description: string
          follower_count: number
          id: string
          institution_type: string
          name: string
          post_count: number
          slug: string
          tagline: string
          updated_at: string
          verification_details: Json
          verification_status: string
          verified: boolean
          website_url: string | null
        }
        Insert: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by: string
          description?: string
          follower_count?: number
          id?: string
          institution_type?: string
          name: string
          post_count?: number
          slug: string
          tagline?: string
          updated_at?: string
          verification_details?: Json
          verification_status?: string
          verified?: boolean
          website_url?: string | null
        }
        Update: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string
          description?: string
          follower_count?: number
          id?: string
          institution_type?: string
          name?: string
          post_count?: number
          slug?: string
          tagline?: string
          updated_at?: string
          verification_details?: Json
          verification_status?: string
          verified?: boolean
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_close_circle: {
        Row: {
          created_at: string
          id: string
          member_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_close_circle_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_close_circle_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_privacy_preferences: {
        Row: {
          active_presence_enabled: boolean
          last_active_enabled: boolean
          read_receipts_enabled: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          active_presence_enabled?: boolean
          last_active_enabled?: boolean
          read_receipts_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          active_presence_enabled?: boolean
          last_active_enabled?: boolean
          read_receipts_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_privacy_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_signal_publisher: {
        Args: { _role?: string; _signal: string; _user: string }
        Returns: undefined
      }
      admin_metrics: { Args: never; Returns: Json }
      admin_moderate: {
        Args: {
          _action: string
          _actor: string
          _reason: string
          _target: string
        }
        Returns: undefined
      }
      block_user: { Args: { p_target_id: string }; Returns: undefined }
      can_view_hub_content: { Args: { _hub: string }; Returns: boolean }
      claim_daily_dot: { Args: never; Returns: Json }
      create_conversation: { Args: { p_recipient_id: string }; Returns: string }
      create_hub: {
        Args: {
          _access?: string
          _category?: string
          _description?: string
          _name: string
          _resources?: Json
          _rules?: string
          _slug: string
          _tagline?: string
        }
        Returns: Json
      }
      create_hub_invite: {
        Args: { _days?: number; _hub: string; _max_uses?: number }
        Returns: string
      }
      create_signal: {
        Args: {
          _description?: string
          _institution_type?: string
          _name: string
          _slug: string
          _tagline?: string
          _website_url?: string
        }
        Returns: Json
      }
      delete_hub: { Args: { _hub: string }; Returns: undefined }
      delete_reping: { Args: { _reping_id: string }; Returns: undefined }
      delete_user_account: { Args: never; Returns: undefined }
      get_creator_analytics: { Args: { _days?: number }; Returns: Json }
      get_message_read_summary: { Args: { _message_id: string }; Returns: Json }
      get_my_dot_summary: { Args: never; Returns: Json }
      get_or_create_conversation: {
        Args: { p_recipient_id: string }
        Returns: string
      }
      get_or_create_direct_conversation: {
        Args: { p_target_user_id: string }
        Returns: string
      }
      get_public_account_tier: { Args: { _user_id: string }; Returns: string }
      get_signal_post_analytics: { Args: { _post_id: string }; Returns: Json }
      get_user_privacy: { Args: { _user: string }; Returns: Json }
      hide_or_delete_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      hub_role: { Args: { _hub: string; _user: string }; Returns: string }
      invite_to_hub: {
        Args: { _hub: string; _username: string }
        Returns: undefined
      }
      is_admin: { Args: { _user?: string }; Returns: boolean }
      is_close_circle_member: {
        Args: { _member_id?: string; _owner_id: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { _conversation_id: string; _user_id?: string }
        Returns: boolean
      }
      is_ping_admin: { Args: never; Returns: boolean }
      join_hub: { Args: { _hub: string; _token?: string }; Returns: string }
      leave_hub: { Args: { _hub: string }; Returns: undefined }
      manage_hub_member: {
        Args: { _action: string; _hub: string; _role?: string; _user: string }
        Returns: undefined
      }
      manage_signal_publisher: {
        Args: {
          _action: string
          _role?: string
          _signal: string
          _username: string
        }
        Returns: undefined
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_hub_broadcast_read: {
        Args: { _broadcast_id: string }
        Returns: undefined
      }
      mark_hub_messages_read: {
        Args: { _hub_id: string; _message_ids: string[] }
        Returns: undefined
      }
      mark_signal_read: { Args: { _post_id: string }; Returns: undefined }
      moderate_hub_ping: {
        Args: { _action: string; _hub: string; _ping: string }
        Returns: undefined
      }
      remove_moment_from_highlight: {
        Args: { _highlight_id: string; _moment_id: string }
        Returns: undefined
      }
      remove_signal_publisher: {
        Args: { _signal: string; _user: string }
        Returns: undefined
      }
      reping_moment: {
        Args: { _audience?: string; _caption?: string; _moment_id: string }
        Returns: string
      }
      request_signal_verification: {
        Args: { _details?: Json; _signal: string }
        Returns: undefined
      }
      revoke_hub_invite: { Args: { _invite: string }; Returns: undefined }
      save_profile_connection: {
        Args: {
          _handle: string
          _is_primary: boolean
          _is_public: boolean
          _platform: string
        }
        Returns: undefined
      }
      send_message: {
        Args: {
          p_content: string
          p_conversation_id: string
          p_media_type?: string
          p_media_url?: string
        }
        Returns: Json
      }
      send_private_message: {
        Args: {
          p_content: string
          p_conversation_id: string
          p_media_type?: string
          p_media_url?: string
        }
        Returns: Json
      }
      share_ping_to_hub: {
        Args: { _hub: string; _intent?: string; _ping: string }
        Returns: undefined
      }
      signal_role: { Args: { _signal: string; _user: string }; Returns: string }
      toggle_follow_signal: { Args: { _signal: string }; Returns: boolean }
      toggle_hub_message_reaction: {
        Args: { _message_id: string; _reaction?: string }
        Returns: Json
      }
      toggle_like_moment: {
        Args: { _moment_id: string; _reaction?: string }
        Returns: boolean
      }
      unblock_user: { Args: { p_target_id: string }; Returns: undefined }
      update_highlight: {
        Args: {
          _cover_url?: string
          _highlight_id: string
          _is_private?: boolean
          _title: string
        }
        Returns: undefined
      }
      update_hub: {
        Args: {
          _access?: string
          _category?: string
          _description?: string
          _hub: string
          _name: string
          _resources?: Json
          _rules?: string
          _tagline?: string
        }
        Returns: {
          access: string
          allow_member_broadcasts: boolean
          category: string
          created_at: string
          description: string
          hidden_at: string | null
          id: string
          member_count: number
          member_limit: number
          name: string
          owner_id: string
          ping_count: number
          resources: Json
          rules: string
          slug: string
          tagline: string
          updated_at: string
          verification_status: string
          verified: boolean
        }
        SetofOptions: {
          from: "*"
          to: "hubs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_signal: {
        Args: {
          _avatar_url?: string
          _description?: string
          _institution_type?: string
          _name: string
          _signal: string
          _tagline?: string
          _website_url?: string
        }
        Returns: Json
      }
      upgrade_account_with_dots: {
        Args: { _billing_cycle?: string; _tier: string }
        Returns: Json
      }
      verify_signal: {
        Args: { _signal: string; _status: string }
        Returns: undefined
      }
      view_moment: { Args: { _moment_id: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
