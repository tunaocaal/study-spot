
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "reservations": {
                  Row: {
                    "confirmed_at": string | null,"created_at": string,"end_reason": string | null,"ended_at": string | null,"ends_at": string,"id": string,"report_deadline": string | null,"reported_at": string | null,"reported_by": string | null,"seat_id": string,"starts_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"created_at"?: string,"end_reason"?: string | null,"ended_at"?: string | null,"ends_at": string,"id"?: string,"report_deadline"?: string | null,"reported_at"?: string | null,"reported_by"?: string | null,"seat_id": string,"starts_at"?: string,"user_id": string
                  }
                  Update: {
                    "confirmed_at"?: string | null,"created_at"?: string,"end_reason"?: string | null,"ended_at"?: string | null,"ends_at"?: string,"id"?: string,"report_deadline"?: string | null,"reported_at"?: string | null,"reported_by"?: string | null,"seat_id"?: string,"starts_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservations_seat_id_fkey"
      columns: ["seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["id"]
    }
                  ]
                },"seat_reports": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"note": string | null,"reporter_id": string,"reservation_id": string,"seat_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"note"?: string | null,"reporter_id": string,"reservation_id": string,"seat_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"reporter_id"?: string,"reservation_id"?: string,"seat_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seat_reports_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seat_reports_seat_id_fkey"
      columns: ["seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["id"]
    }
                  ]
                },"seat_status": {
                  Row: {
                    "occupied_until": string | null,"report_deadline": string | null,"seat_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "occupied_until"?: string | null,"report_deadline"?: string | null,"seat_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "occupied_until"?: string | null,"report_deadline"?: string | null,"seat_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seat_status_seat_id_fkey"
      columns: ["seat_id"]
isOneToOne: true
      referencedRelation: "seats"
      referencedColumns: ["id"]
    }
                  ]
                },"seats": {
                  Row: {
                    "has_outlet": boolean,"id": string,"is_accessible": boolean,"is_active": boolean,"number": number,"power_strip": string | null,"row_index": number,"side": string,"table_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "has_outlet"?: boolean,"id": string,"is_accessible"?: boolean,"is_active"?: boolean,"number": number,"power_strip"?: string | null,"row_index": number,"side": string,"table_id": string
                  }
                  Update: {
                    "has_outlet"?: boolean,"id"?: string,"is_accessible"?: boolean,"is_active"?: boolean,"number"?: number,"power_strip"?: string | null,"row_index"?: number,"side"?: string,"table_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "confirm_presence":
{ Args: Record<PropertyKey, never>; Returns: {
              "confirmed_at": string | null,
"created_at": string,
"end_reason": string | null,
"ended_at": string | null,
"ends_at": string,
"id": string,
"report_deadline": string | null,
"reported_at": string | null,
"reported_by": string | null,
"seat_id": string,
"starts_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"end_reservation":
{ Args: Record<PropertyKey, never>; Returns: {
              "confirmed_at": string | null,
"created_at": string,
"end_reason": string | null,
"ended_at": string | null,
"ends_at": string,
"id": string,
"report_deadline": string | null,
"reported_at": string | null,
"reported_by": string | null,
"seat_id": string,
"starts_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"extend_reservation":
{ Args: { "p_minutes": number }; Returns: {
              "confirmed_at": string | null,
"created_at": string,
"end_reason": string | null,
"ended_at": string | null,
"ends_at": string,
"id": string,
"report_deadline": string | null,
"reported_at": string | null,
"reported_by": string | null,
"seat_id": string,
"starts_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"get_my_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"refresh_seat_status":
{ Args: { "p_seat_id": string }; Returns: undefined
                           },
"report_seat":
{ Args: { "p_kind": string,"p_note"?: string,"p_seat_id": string }; Returns: string
                           },
"require_user":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"reserve_seat":
{ Args: { "p_minutes": number,"p_seat_id": string }; Returns: {
              "confirmed_at": string | null,
"created_at": string,
"end_reason": string | null,
"ended_at": string | null,
"ends_at": string,
"id": string,
"report_deadline": string | null,
"reported_at": string | null,
"reported_by": string | null,
"seat_id": string,
"starts_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"sweep_reservations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"user_cooldown_until":
{ Args: { "p_user": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
