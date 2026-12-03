export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      absences: {
        Row: {
          during: unknown;
          id: string;
          reason: string;
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          during: unknown;
          id?: string;
          reason?: string;
          worker_id: string;
        };
        Update: {
          during?: unknown;
          id?: string;
          reason?: string;
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'absences_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: number;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          request_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'change_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      bookings: {
        Row: {
          during: unknown;
          id: string;
          regular_visit_id: string | null;
          service: string;
          site_id: string;
          status: string;
          tasks: string[];
        };
        ComputedFields: never;
        Insert: {
          during: unknown;
          id?: string;
          regular_visit_id?: string | null;
          service?: string;
          site_id: string;
          status?: string;
          tasks: string[];
        };
        Update: {
          during?: unknown;
          id?: string;
          regular_visit_id?: string | null;
          service?: string;
          site_id?: string;
          status?: string;
          tasks?: string[];
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_regular_visit_id_fkey';
            columns: ['regular_visit_id'];
            isOneToOne: false;
            referencedRelation: 'regular_visits';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_site_id_fkey';
            columns: ['site_id'];
            isOneToOne: false;
            referencedRelation: 'sites';
            referencedColumns: ['id'];
          },
        ];
      };
      change_requests: {
        Row: {
          booking_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          customer_note: string;
          decided_at: string | null;
          decision_reason: string | null;
          id: string;
          kind: string;
          requested_duration_minutes: number | null;
          requested_start: string | null;
          requested_tasks: string[] | null;
          status: string;
          urgency_at_creation: string;
        };
        ComputedFields: never;
        Insert: {
          booking_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          customer_note?: string;
          decided_at?: string | null;
          decision_reason?: string | null;
          id?: string;
          kind: string;
          requested_duration_minutes?: number | null;
          requested_start?: string | null;
          requested_tasks?: string[] | null;
          status?: string;
          urgency_at_creation: string;
        };
        Update: {
          booking_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          customer_note?: string;
          decided_at?: string | null;
          decision_reason?: string | null;
          id?: string;
          kind?: string;
          requested_duration_minutes?: number | null;
          requested_start?: string | null;
          requested_tasks?: string[] | null;
          status?: string;
          urgency_at_creation?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'change_requests_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_requests_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      regular_visits: {
        Row: {
          duration_minutes: number;
          id: string;
          iso_weekday: number;
          recurrence: string;
          site_id: string;
          start_local: string;
          starts_on: string;
          tasks: string[];
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          duration_minutes: number;
          id?: string;
          iso_weekday: number;
          recurrence: string;
          site_id: string;
          start_local: string;
          starts_on: string;
          tasks: string[];
          worker_id: string;
        };
        Update: {
          duration_minutes?: number;
          id?: string;
          iso_weekday?: number;
          recurrence?: string;
          site_id?: string;
          start_local?: string;
          starts_on?: string;
          tasks?: string[];
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'regular_visits_site_id_fkey';
            columns: ['site_id'];
            isOneToOne: false;
            referencedRelation: 'sites';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'regular_visits_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      reserve_slots: {
        Row: {
          during: unknown;
          id: string;
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          during: unknown;
          id?: string;
          worker_id: string;
        };
        Update: {
          during?: unknown;
          id?: string;
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reserve_slots_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      shifts: {
        Row: {
          booking_id: string;
          during: unknown;
          id: string;
          status: string;
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          booking_id: string;
          during: unknown;
          id?: string;
          status?: string;
          worker_id: string;
        };
        Update: {
          booking_id?: string;
          during?: unknown;
          id?: string;
          status?: string;
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shifts_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      sites: {
        Row: {
          address: string;
          area: string;
          customer_id: string;
          id: string;
          kind: string;
          name: string;
          required_qualifications: string[];
          site_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          area: string;
          customer_id: string;
          id?: string;
          kind?: string;
          name: string;
          required_qualifications?: string[];
          site_type?: string | null;
        };
        Update: {
          address?: string;
          area?: string;
          customer_id?: string;
          id?: string;
          kind?: string;
          name?: string;
          required_qualifications?: string[];
          site_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sites_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      slot_offers: {
        Row: {
          during: unknown;
          id: string;
          is_regular: boolean;
          request_id: string;
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          during: unknown;
          id?: string;
          is_regular?: boolean;
          request_id: string;
          worker_id: string;
        };
        Update: {
          during?: unknown;
          id?: string;
          is_regular?: boolean;
          request_id?: string;
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'slot_offers_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'change_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'slot_offers_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      worker_availability: {
        Row: {
          end_local: string;
          id: string;
          iso_weekday: number;
          start_local: string;
          worker_id: string;
        };
        ComputedFields: never;
        Insert: {
          end_local: string;
          id?: string;
          iso_weekday: number;
          start_local: string;
          worker_id: string;
        };
        Update: {
          end_local?: string;
          id?: string;
          iso_weekday?: number;
          start_local?: string;
          worker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'worker_availability_worker_id_fkey';
            columns: ['worker_id'];
            isOneToOne: false;
            referencedRelation: 'workers';
            referencedColumns: ['id'];
          },
        ];
      };
      workers: {
        Row: {
          contract_minutes_per_week: number;
          id: string;
          name: string;
          qualifications: string[];
          skills: string[];
        };
        ComputedFields: never;
        Insert: {
          contract_minutes_per_week: number;
          id?: string;
          name: string;
          qualifications?: string[];
          skills?: string[];
        };
        Update: {
          contract_minutes_per_week?: number;
          id?: string;
          name?: string;
          qualifications?: string[];
          skills?: string[];
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      allowed_qualifications: { Args: Record<PropertyKey, never>; Returns: string[] };
      allowed_recurrences: { Args: Record<PropertyKey, never>; Returns: string[] };
      allowed_services: { Args: Record<PropertyKey, never>; Returns: string[] };
      allowed_skills: { Args: Record<PropertyKey, never>; Returns: string[] };
      allowed_tasks: { Args: Record<PropertyKey, never>; Returns: string[] };
      approve_skip: { Args: { p_request_id: string }; Returns: Json };
      assign_shift: {
        Args: { p_override_reason?: string; p_request_id: string; p_worker_id: string };
        Returns: Json;
      };
      choose_slot: { Args: { p_request_id: string; p_start: string }; Returns: Json };
      decline_slots: { Args: { p_request_id: string }; Returns: Json };
      demo_add_booking: {
        Args: {
          p_end: string;
          p_site_id: string;
          p_start: string;
          p_tasks: string[];
          p_worker_id: string;
        };
        Returns: string;
      };
      demo_add_home_booking: {
        Args: {
          p_end: string;
          p_service: string;
          p_site_id: string;
          p_start: string;
          p_tasks: string[];
          p_worker_id: string;
        };
        Returns: string;
      };
      demo_first_weekday: { Args: { p_from: string; p_isodow: number }; Returns: string };
      demo_local: { Args: { p_day: string; p_time: string }; Returns: string };
      demo_week_days: {
        Args: { p_count: number; p_day: string; p_skip: string[] };
        Returns: string[];
      };
      demo_working_start: { Args: { p_at: string }; Returns: string };
      ensure_demo_users: { Args: Record<PropertyKey, never>; Returns: undefined };
      generate_regular_bookings: { Args: { p_from: string; p_to: string }; Returns: undefined };
      is_bounded_range: { Args: { r: unknown }; Returns: boolean };
      is_supervisor: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_booking_recurrences: {
        Args: Record<PropertyKey, never>;
        Returns: {
          booking_id: string;
          iso_weekday: number;
          recurrence: string;
          start_local: string;
        }[];
      };
      my_customer_id: { Args: Record<PropertyKey, never>; Returns: string };
      my_regular_cleaners: {
        Args: Record<PropertyKey, never>;
        Returns: {
          first_name: string;
          site_id: string;
        }[];
      };
      my_slot_offers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          during: unknown;
          regular_first_name: string;
          request_id: string;
        }[];
      };
      propose_slots: { Args: { p_request_id: string; p_slots: Json }; Returns: Json };
      reassign_regular_visit: {
        Args: { p_booking_ids: string[]; p_from: string; p_visit_id: string; p_worker_id: string };
        Returns: Json;
      };
      reject_request: { Args: { p_reason: string; p_request_id: string }; Returns: Json };
      reset_demo: { Args: Record<PropertyKey, never>; Returns: undefined };
      reset_demo_if_stale: { Args: Record<PropertyKey, never>; Returns: boolean };
      seed_demo: { Args: { p_now: string }; Returns: undefined };
      tasks_for_site_kind: { Args: { p_kind: string }; Returns: string[] };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
