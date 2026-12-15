// Hand-written until `supabase gen types typescript` can be run against the live DB.
// After applying migrations, regenerate with:
//   npx supabase gen types typescript --project-id <project-id> > src/lib/supabase/types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

// 'hr' is the HR *and* Finance role — one person does both jobs (Nic,
// 2026-09-04). If they are ever split, add 'finance' here and update
// src/lib/auth/capabilities.ts; nothing else should test for 'hr' directly.
export type Role        = 'sales' | 'scheduler' | 'installer' | 'admin' | 'designer' | 'coordinator' | 'production' | 'hr'
export type JobStatus   = 'scheduled' | 'pending' | 'awaiting_approval' | 'awaiting_date' | 'completed'
export type FileKind    = 'photo' | 'voice' | 'do' | 'attachment' | 'completion' | 'url_link' | 'production_instructions' | 'external_verification' | 'design_brief'
export type MessageKind = 'text' | 'voice'
export type LangCode    = 'en' | 'zh' | 'bn'
export type Punctuality = 'strict' | 'flexible'

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id:                string
          auth_id:           string | null
          email:             string | null
          name:              string
          role:              Role
          telegram_chat_id:  string | null
          lang:              LangCode
          phone:             string | null
          digest_subscriber: boolean
          visibility:        string[]
          years_experience:  number | null
          skills:            string[]
          subrole:           string | null
          is_driver:         boolean
          qualifications:    string[]
          created_at:        string
          deleted_at:        string | null
        }
        Insert: Omit<Database['public']['Tables']['users']['Row'], 'id' | 'created_at'> & {
          id?:         string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['users']['Insert']>
        Relationships: []
      }

      jobs: {
        Row: {
          id:                      string
          status:                  JobStatus
          project_title:           string | null
          date:                    string | null
          date_end:                string | null
          time_start:              string | null
          time_end:                string | null
          client:                  string
          location:                string
          description:             string | null
          client_poc_name:         string | null
          client_poc_phone:        string | null
          sales_poc_id:            string | null
          created_by:              string | null
          production_ready:        boolean
          do_issued:               boolean
          punctuality:             Punctuality
          production_instructions: string | null
          notes:                   string | null
          sheet_note:              string | null
          approved_by:             string | null
          approved_at:             string | null
          completed_at:            string | null
          scheduled_at:            string | null
          r2_folder:               string | null
          // Map coordinates of the picked Google Place (migration 0061).
          // NULL when the address was typed by hand. Read by nothing yet —
          // deliberate capture for a future proximity feature, 2026-09-16.
          lat:                     number | null
          lng:                     number | null
          completion_override:     boolean
          design_brief:            string | null
          design_due_date:         string | null
          design_due_manual:       boolean
          design_complexity:       number | null
          design_confidence:       'ok' | 'low' | null
          design_score_reason:     string | null
          design_scored_at:        string | null
          design_completed_at:     string | null
          design_completed_by:     string | null
          design_rated_complexity: number | null
          design_rating_suspect:   boolean
          design_rating_resolution: 'kept' | 'discarded' | null
          // To arrange (migration 0068). null = not in To arrange. Shape of
          // `arrangement`: src/lib/utils/arrange-rules.ts (parseArrangement).
          arrange_state:           string | null
          arrangement:             Json | null
          // Jobs tab groups (migration 0072). null = not grouped.
          group_id:                string | null
          // "None" on the Designers row (migration 0074).
          no_designer:             boolean
          visibility:              string[]
          created_at:              string
          updated_at:              string
        }
        Insert: Omit<
          Database['public']['Tables']['jobs']['Row'],
          'id' | 'created_at' | 'updated_at' | 'created_by' | 'scheduled_at' | 'project_title' | 'date_end' | 'r2_folder' | 'lat' | 'lng' | 'design_brief' | 'design_due_date' | 'design_due_manual' | 'design_complexity' | 'design_confidence' | 'design_score_reason' | 'design_scored_at' | 'design_completed_at' | 'design_completed_by' | 'design_rated_complexity' | 'design_rating_suspect' | 'design_rating_resolution' | 'arrange_state' | 'arrangement' | 'group_id' | 'no_designer'
        > & {
          no_designer?:            boolean
          id?:                     string
          created_at?:             string
          updated_at?:             string
          created_by?:             string | null
          scheduled_at?:           string | null
          project_title?:          string | null
          date_end?:               string | null
          r2_folder?:              string | null
          lat?:                    number | null
          lng?:                    number | null
          design_brief?:           string | null
          design_due_date?:        string | null
          design_due_manual?:      boolean
          design_complexity?:      number | null
          design_confidence?:      'ok' | 'low' | null
          design_score_reason?:    string | null
          design_scored_at?:       string | null
          design_completed_at?:    string | null
          design_completed_by?:    string | null
          design_rated_complexity?: number | null
          design_rating_suspect?:  boolean
          design_rating_resolution?: 'kept' | 'discarded' | null
          arrange_state?:          string | null
          arrangement?:            Json | null
          group_id?:               string | null
        }
        Update: Partial<Database['public']['Tables']['jobs']['Insert']>
        Relationships: []
      }

      job_financials: {
        Row: {
          job_id:        string
          quote_amount:  number | null
          supplier_cost: number | null
          margin_notes:  string | null
          visibility:    string[]
        }
        Insert: Database['public']['Tables']['job_financials']['Row']
        Update: Partial<Database['public']['Tables']['job_financials']['Row']>
        Relationships: []
      }

      job_assignees: {
        Row: {
          job_id:           string
          user_id:          string
          is_suggestion:    boolean
          suggested_by:     string | null
          is_sub_installer: boolean
        }
        Insert: Omit<Database['public']['Tables']['job_assignees']['Row'], 'is_suggestion' | 'suggested_by' | 'is_sub_installer'> & {
          is_suggestion?:    boolean
          suggested_by?:     string | null
          is_sub_installer?: boolean
        }
        Update: Partial<Database['public']['Tables']['job_assignees']['Row']>
        Relationships: []
      }

      job_designers: {
        Row:    { job_id: string; user_id: string; assigned_at: string }
        Insert: { job_id: string; user_id: string; assigned_at?: string }
        Update: { job_id?: string; user_id?: string; assigned_at?: string }
        Relationships: []
      }

      files: {
        Row: {
          id:          string
          job_id:      string | null
          kind:        FileKind
          r2_key:      string
          name:        string | null
          uploader_id: string | null
          bucket_id:   string | null
          url_text:    string | null
          visibility:  string[]
          ts:          string
        }
        Insert: Omit<Database['public']['Tables']['files']['Row'], 'id' | 'ts' | 'name'> & {
          id?:   string
          ts?:   string
          name?: string | null
        }
        Update: Partial<Database['public']['Tables']['files']['Insert']>
        Relationships: []
      }

      design_scores: {
        Row: {
          id: string; job_id: string; trigger_kind: string; model: string
          complexity: number; proposed_due: string | null; reason: string
          confidence: 'ok' | 'low'; created_at: string
        }
        Insert: {
          id?: string; job_id: string; trigger_kind: string; model: string
          complexity: number; proposed_due?: string | null; reason: string
          confidence: 'ok' | 'low'; created_at?: string
        }
        Update: Record<string, never>
        Relationships: []
      }

      messages: {
        Row: {
          id:         string
          job_id:     string
          author_id:  string | null
          kind:       MessageKind
          content:    string | null
          voice_url:  string | null
          visibility: string[]
          ts:         string
        }
        Insert: Omit<Database['public']['Tables']['messages']['Row'], 'id' | 'ts'> & {
          id?: string
          ts?: string
        }
        Update: Partial<Database['public']['Tables']['messages']['Insert']>
        Relationships: []
      }

      asst_chats: {
        Row: {
          id:         string
          user_id:    string
          msgs:       Json
          embedding:  string | null
          topic:      string | null
          entities:   string[] | null
          tags:       string[] | null
          importance: number | null
          pinned:     boolean
          visibility: string[]
          summary:    string | null
          project_id: string | null
          ts:         string
          updated_at: string
        }
        Insert: {
          id?:         string
          user_id:     string
          msgs:        Json
          embedding?:  string | null
          topic?:      string | null
          entities?:   string[] | null
          tags?:       string[] | null
          importance?: number | null
          pinned?:     boolean
          visibility:  string[]
          summary?:    string | null
          project_id?: string | null
          ts?:         string
          updated_at?: string
        }
        Update: {
          id?:         string
          user_id?:    string
          msgs?:       Json
          embedding?:  string | null
          topic?:      string | null
          entities?:   string[] | null
          tags?:       string[] | null
          importance?: number | null
          pinned?:     boolean
          visibility?: string[]
          summary?:    string | null
          project_id?: string | null
          ts?:         string
          updated_at?: string
        }
        Relationships: []
      }

      asst_projects: {
        Row: {
          id:           string
          user_id:      string
          name:         string
          instructions: string | null
          created_at:   string
          updated_at:   string
        }
        Insert: {
          id?:           string
          user_id:       string
          name:          string
          instructions?: string | null
          created_at?:   string
          updated_at?:   string
        }
        Update: {
          id?:           string
          user_id?:      string
          name?:         string
          instructions?: string | null
          created_at?:   string
          updated_at?:   string
        }
        Relationships: []
      }

      asst_project_files: {
        Row: {
          id:         string
          project_id: string
          name:       string
          r2_key:     string
          mime:       string
          size:       number
          created_at: string
        }
        Insert: {
          id?:         string
          project_id:  string
          name:        string
          r2_key:      string
          mime:        string
          size:        number
          created_at?: string
        }
        Update: {
          id?:         string
          project_id?: string
          name?:       string
          r2_key?:     string
          mime?:       string
          size?:       number
          created_at?: string
        }
        Relationships: []
      }

      kb_chunks: {
        Row: {
          id:          string
          source_path: string
          chunk_index: number
          content:     string
          embedding:   string | null
          tags:        string[] | null
          visibility:  string[]
          updated_at:  string
        }
        Insert: Omit<
          Database['public']['Tables']['kb_chunks']['Row'],
          'id' | 'updated_at'
        > & { id?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['kb_chunks']['Insert']>
        Relationships: []
      }

      digest_votes: {
        Row: {
          id:       string
          chat_id:  string
          voter_id: string
          vote:     'yes' | 'no'
          ts:       string
        }
        Insert: Omit<Database['public']['Tables']['digest_votes']['Row'], 'id' | 'ts'> & {
          id?: string
          ts?: string
        }
        Update: Partial<Database['public']['Tables']['digest_votes']['Insert']>
        Relationships: []
      }

      api_usage_logs: {
        Row: {
          id:             string
          service:        string
          endpoint:       string
          called_by:      string | null
          job_id:         string | null
          tokens_in:      number | null
          tokens_out:     number | null
          estimated_cost: number | null
          ip_address:     string | null
          user_agent:     string | null
          ts:             string
        }
        Insert: Omit<Database['public']['Tables']['api_usage_logs']['Row'], 'id' | 'ts'> & {
          id?: string
          ts?: string
        }
        Update: Partial<Database['public']['Tables']['api_usage_logs']['Insert']>
        Relationships: []
      }

      events: {
        Row: {
          id:           string
          actor_id:     string | null
          kind:         string
          target_id:    string | null
          target_table: string | null
          payload:      Json | null
          visibility:   string[]
          ts:           string
        }
        Insert: Omit<Database['public']['Tables']['events']['Row'], 'id' | 'ts'> & {
          id?: string
          ts?: string
        }
        Update: Partial<Database['public']['Tables']['events']['Insert']>
        Relationships: []
      }

      crash_logs: {
        Row: {
          id:              string
          occurred_at:     string
          route:           string
          error_message:   string
          stack_trace:     string | null
          component_stack: string | null
          user_id:         string | null
          user_email:      string | null
          user_agent:      string | null
          markdown_body:   string
          resolved:        boolean
        }
        Insert: Omit<
          Database['public']['Tables']['crash_logs']['Row'],
          'id' | 'occurred_at' | 'user_id' | 'resolved'
        > & {
          id?:          string
          occurred_at?: string
          user_id?:     string | null
          resolved?:    boolean
        }
        Update: Partial<Database['public']['Tables']['crash_logs']['Insert']>
        Relationships: []
      }

      attachment_buckets: {
        Row: {
          id:         string
          job_id:     string
          name:       string
          position:   number
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['attachment_buckets']['Row'], 'id' | 'created_at'> & {
          id?: string; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['attachment_buckets']['Insert']>
        Relationships: []
      }

      external_contacts: {
        Row: {
          id:         string
          name:       string
          phone:      string
          token:      string
          deleted_at: string | null
          created_by: string | null
          created_at: string
        }
        Insert: Omit<
          Database['public']['Tables']['external_contacts']['Row'],
          'id' | 'token' | 'deleted_at' | 'created_at'
        > & { id?: string; token?: string; deleted_at?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['external_contacts']['Insert']>
        Relationships: []
      }

      job_external_contacts: {
        Row: {
          job_id:        string
          contact_id:    string
          status:        'pending' | 'accepted' | 'declined'
          is_suggestion: boolean
          suggested_by:  string | null
          assigned_at:   string
        }
        Insert: Omit<
          Database['public']['Tables']['job_external_contacts']['Row'],
          'status' | 'is_suggestion' | 'suggested_by' | 'assigned_at'
        > & {
          status?:        'pending' | 'accepted' | 'declined'
          is_suggestion?: boolean
          suggested_by?:  string | null
          assigned_at?:   string
        }
        Update: Partial<Database['public']['Tables']['job_external_contacts']['Row']>
        Relationships: []
      }

      job_tasks: {
        Row: {
          id:           string
          job_id:       string
          text:         string
          created_by:   string | null
          sort_order:   number
          is_completed: boolean
          completed_by: string | null
          completed_at: string | null
          created_at:   string
        }
        Insert: Omit<
          Database['public']['Tables']['job_tasks']['Row'],
          'id' | 'is_completed' | 'completed_by' | 'completed_at' | 'created_at'
        > & {
          id?:           string
          is_completed?: boolean
          completed_by?: string | null
          completed_at?: string | null
          created_at?:   string
        }
        Update: Partial<Database['public']['Tables']['job_tasks']['Insert']>
        Relationships: []
      }

      clients: {
        Row:    { id: string; name: string }
        Insert: { id?: string; name: string }
        Update: Partial<{ id: string; name: string }>
        Relationships: []
      }

      client_contacts: {
        Row:    { id: string; client_id: string; name: string }
        Insert: { id?: string; client_id: string; name: string }
        Update: Partial<{ id: string; client_id: string; name: string }>
        Relationships: []
      }

      bug_reports: {
        Row: {
          id:             string
          user_email:     string | null
          user_role:      string | null
          route:          string | null
          message:        string
          priority:       'low' | 'medium' | 'high' | 'urgent'
          status:         'open' | 'fixed' | 'closed'
          screenshot_key: string | null
          markdown_file:  string | null
          ip_address:     string | null
          platform:       string | null
          browser:        string | null
          os:             string | null
          screen:         string | null
          created_at:       string
          resolved_at:      string | null
          github_issue_url: string | null
        }
        Insert: Omit<
          Database['public']['Tables']['bug_reports']['Row'],
          'id' | 'created_at' | 'status' | 'resolved_at' | 'github_issue_url'
        > & {
          id?:               string
          created_at?:       string
          status?:           'open' | 'fixed' | 'closed'
          resolved_at?:      string | null
          github_issue_url?: string | null
        }
        Update: Partial<Database['public']['Tables']['bug_reports']['Insert']>
        Relationships: []
      }
      user_leaves: {
        Row: {
          id:            string
          user_id:       string
          date_start:    string
          date_end:      string
          start_portion: 'full' | 'am' | 'pm'
          end_portion:   'full' | 'am' | 'pm'
          created_by:    string | null
          created_at:    string
          updated_at:    string
        }
        Insert: Omit<Database['public']['Tables']['user_leaves']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?:         string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['user_leaves']['Insert']>
        Relationships: []
      }
      user_leave_details: {
        Row: {
          leave_id:   string
          leave_type: 'annual' | 'medical' | 'emergency' | 'other'
          note:       string | null
        }
        Insert: Database['public']['Tables']['user_leave_details']['Row']
        Update: Partial<Database['public']['Tables']['user_leave_details']['Row']>
        Relationships: []
      }
      public_holidays: {
        Row: {
          id:           string
          holiday_date: string
          name:         string
        }
        Insert: Omit<Database['public']['Tables']['public_holidays']['Row'], 'id'> & { id?: string }
        Update: Partial<Database['public']['Tables']['public_holidays']['Insert']>
        Relationships: []
      }
      company_events: {
        Row: {
          id:         string
          name:       string
          date_start: string
          date_end:   string
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['company_events']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?:         string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['company_events']['Insert']>
        Relationships: []
      }
      away_trips: {
        Row: {
          id:         string
          title:      string
          business:   string | null
          location:   string | null
          start_date: string
          start_time: string
          end_date:   string
          end_time:   string
          note:       string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['away_trips']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?:         string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['away_trips']['Insert']>
        Relationships: []
      }
      away_trip_people: {
        Row:    { trip_id: string; user_id: string }
        Insert: { trip_id: string; user_id: string }
        Update: Partial<{ trip_id: string; user_id: string }>
        Relationships: []
      }
    }

    Views: Record<string, never>

    Functions: {
      get_my_id:   { Args: Record<string, never>; Returns: string }
      get_my_role: { Args: Record<string, never>; Returns: string }
      match_kb_chunks: {
        Args: { query_embedding: number[]; match_threshold?: number; match_count?: number }
        Returns: { id: string; source_path: string; content: string; tags: string[] | null; similarity: number }[]
      }
      match_asst_chats: {
        Args: { query_embedding: number[]; match_threshold?: number; match_count?: number; project_filter?: string | null }
        Returns: { id: string; topic: string | null; summary: string | null; msgs: Json; tags: string[] | null; importance: number | null; similarity: number }[]
      }
    }

    Enums: {
      user_role:    Role
      job_status:   JobStatus
      file_kind:    FileKind
      message_kind: MessageKind
      punctuality:  Punctuality
    }
  }
}
