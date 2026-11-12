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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      account_heads: {
        Row: {
          account_type: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_bank: boolean
          is_cash: boolean
          is_system: boolean
          name: string
          parent_id: string | null
          society_id: string
          updated_at: string
        }
        Insert: {
          account_type: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_bank?: boolean
          is_cash?: boolean
          is_system?: boolean
          name: string
          parent_id?: string | null
          society_id: string
          updated_at?: string
        }
        Update: {
          account_type?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_bank?: boolean
          is_cash?: boolean
          is_system?: boolean
          name?: string
          parent_id?: string | null
          society_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_heads_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "account_heads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_heads_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          description: string | null
          id: string
          ip_address: string | null
          module: string
          new_value: Json | null
          old_value: Json | null
          record_id: string | null
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          action: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          module: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          module?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      branches: {
        Row: {
          address: string | null
          city: string | null
          code: string
          contact_number: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          society_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          code: string
          contact_number?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          society_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          code?: string
          contact_number?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          society_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_batches: {
        Row: {
          bank_total: number
          batch_number: string
          cash_total: number
          closed_at: string | null
          collection_date: string
          collector_id: string | null
          counted_bank: number
          counted_cash: number
          counted_total: number
          counted_transfer: number
          created_at: string
          created_by: string | null
          difference: number
          expected_bank: number
          expected_cash: number
          expected_total: number
          expected_transfer: number
          id: string
          reconciled_at: string | null
          reconciled_by: string | null
          remarks: string | null
          society_id: string
          status: string
          total_amount: number
          transfer_total: number
          updated_at: string
        }
        Insert: {
          bank_total?: number
          batch_number: string
          cash_total?: number
          closed_at?: string | null
          collection_date?: string
          collector_id?: string | null
          counted_bank?: number
          counted_cash?: number
          counted_total?: number
          counted_transfer?: number
          created_at?: string
          created_by?: string | null
          difference?: number
          expected_bank?: number
          expected_cash?: number
          expected_total?: number
          expected_transfer?: number
          id?: string
          reconciled_at?: string | null
          reconciled_by?: string | null
          remarks?: string | null
          society_id: string
          status?: string
          total_amount?: number
          transfer_total?: number
          updated_at?: string
        }
        Update: {
          bank_total?: number
          batch_number?: string
          cash_total?: number
          closed_at?: string | null
          collection_date?: string
          collector_id?: string | null
          counted_bank?: number
          counted_cash?: number
          counted_total?: number
          counted_transfer?: number
          created_at?: string
          created_by?: string | null
          difference?: number
          expected_bank?: number
          expected_cash?: number
          expected_total?: number
          expected_transfer?: number
          id?: string
          reconciled_at?: string | null
          reconciled_by?: string | null
          remarks?: string | null
          society_id?: string
          status?: string
          total_amount?: number
          transfer_total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_batches_collector_id_fkey"
            columns: ["collector_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_batches_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_accounts: {
        Row: {
          account_number: string
          balance: number
          closed_date: string | null
          created_at: string
          created_by: string | null
          deposit_type: string
          id: string
          installment_amount: number | null
          interest_rate: number
          maturity_amount: number | null
          maturity_date: string | null
          member_id: string
          nominee_name: string | null
          opened_date: string
          principal_amount: number
          product_id: string
          remarks: string | null
          society_id: string
          status: string
          tenure_months: number | null
          updated_at: string
        }
        Insert: {
          account_number: string
          balance?: number
          closed_date?: string | null
          created_at?: string
          created_by?: string | null
          deposit_type: string
          id?: string
          installment_amount?: number | null
          interest_rate?: number
          maturity_amount?: number | null
          maturity_date?: string | null
          member_id: string
          nominee_name?: string | null
          opened_date?: string
          principal_amount?: number
          product_id: string
          remarks?: string | null
          society_id: string
          status?: string
          tenure_months?: number | null
          updated_at?: string
        }
        Update: {
          account_number?: string
          balance?: number
          closed_date?: string | null
          created_at?: string
          created_by?: string | null
          deposit_type?: string
          id?: string
          installment_amount?: number | null
          interest_rate?: number
          maturity_amount?: number | null
          maturity_date?: string | null
          member_id?: string
          nominee_name?: string | null
          opened_date?: string
          principal_amount?: number
          product_id?: string
          remarks?: string | null
          society_id?: string
          status?: string
          tenure_months?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_accounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_accounts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "deposit_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_accounts_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_products: {
        Row: {
          code: string
          created_at: string
          id: string
          installment_frequency: string
          interest_rate: number
          is_active: boolean
          max_amount: number | null
          max_tenure_months: number | null
          min_amount: number
          min_tenure_months: number | null
          name: string
          premature_penalty_rate: number
          product_type: string
          society_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          installment_frequency?: string
          interest_rate?: number
          is_active?: boolean
          max_amount?: number | null
          max_tenure_months?: number | null
          min_amount?: number
          min_tenure_months?: number | null
          name: string
          premature_penalty_rate?: number
          product_type: string
          society_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          installment_frequency?: string
          interest_rate?: number
          is_active?: boolean
          max_amount?: number | null
          max_tenure_months?: number | null
          min_amount?: number
          min_tenure_months?: number | null
          name?: string
          premature_penalty_rate?: number
          product_type?: string
          society_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_products_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_transactions: {
        Row: {
          amount: number
          balance_after: number
          collection_date: string | null
          collector_id: string | null
          created_at: string
          created_by: string | null
          deposit_account_id: string
          id: string
          is_reversed: boolean
          journal_entry_id: string | null
          member_id: string
          narration: string | null
          payment_mode: string
          receipt_number: string
          reversal_of: string | null
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          society_id: string
          txn_date: string
          txn_number: string
          txn_type: string
        }
        Insert: {
          amount: number
          balance_after: number
          collection_date?: string | null
          collector_id?: string | null
          created_at?: string
          created_by?: string | null
          deposit_account_id: string
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id: string
          narration?: string | null
          payment_mode?: string
          receipt_number: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          society_id: string
          txn_date?: string
          txn_number: string
          txn_type: string
        }
        Update: {
          amount?: number
          balance_after?: number
          collection_date?: string | null
          collector_id?: string | null
          created_at?: string
          created_by?: string | null
          deposit_account_id?: string
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id?: string
          narration?: string | null
          payment_mode?: string
          receipt_number?: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          society_id?: string
          txn_date?: string
          txn_number?: string
          txn_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_transactions_collector_id_fkey"
            columns: ["collector_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_deposit_account_id_fkey"
            columns: ["deposit_account_id"]
            isOneToOne: false
            referencedRelation: "deposit_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "deposit_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          is_reversal: boolean
          module: string
          narration: string | null
          reference_id: string | null
          reversal_of: string | null
          society_id: string
          voucher_number: string
        }
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          is_reversal?: boolean
          module?: string
          narration?: string | null
          reference_id?: string | null
          reversal_of?: string | null
          society_id: string
          voucher_number: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          is_reversal?: boolean
          module?: string
          narration?: string | null
          reference_id?: string | null
          reversal_of?: string | null
          society_id?: string
          voucher_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_lines: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          debit: number
          entry_id: string
          id: string
          member_id: string | null
          narration: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          debit?: number
          entry_id: string
          id?: string
          member_id?: string | null
          narration?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          entry_id?: string
          id?: string
          member_id?: string | null
          narration?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_heads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_applications: {
        Row: {
          application_number: string
          applied_date: string
          approved_amount: number | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_remarks: string | null
          first_due_date: string | null
          id: string
          interest_method: string
          interest_rate: number
          member_id: string
          product_id: string
          purpose: string | null
          requested_amount: number
          society_id: string
          status: string
          tenure_months: number
          updated_at: string
        }
        Insert: {
          application_number: string
          applied_date?: string
          approved_amount?: number | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_remarks?: string | null
          first_due_date?: string | null
          id?: string
          interest_method?: string
          interest_rate: number
          member_id: string
          product_id: string
          purpose?: string | null
          requested_amount: number
          society_id: string
          status?: string
          tenure_months: number
          updated_at?: string
        }
        Update: {
          application_number?: string
          applied_date?: string
          approved_amount?: number | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_remarks?: string | null
          first_due_date?: string | null
          id?: string
          interest_method?: string
          interest_rate?: number
          member_id?: string
          product_id?: string
          purpose?: string | null
          requested_amount?: number
          society_id?: string
          status?: string
          tenure_months?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_applications_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_applications_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "loan_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_applications_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_documents: {
        Row: {
          application_id: string
          created_at: string
          doc_type: string
          file_name: string | null
          file_path: string | null
          id: string
          is_received: boolean
          party: string
          reference: string | null
          remarks: string | null
          uploaded_by: string | null
        }
        Insert: {
          application_id: string
          created_at?: string
          doc_type: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          is_received?: boolean
          party?: string
          reference?: string | null
          remarks?: string | null
          uploaded_by?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string
          doc_type?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          is_received?: boolean
          party?: string
          reference?: string | null
          remarks?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loan_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "loan_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_guarantors: {
        Row: {
          address: string | null
          application_id: string
          created_at: string
          full_name: string
          id: string
          member_id: string | null
          mobile: string | null
          relationship: string | null
        }
        Insert: {
          address?: string | null
          application_id: string
          created_at?: string
          full_name: string
          id?: string
          member_id?: string | null
          mobile?: string | null
          relationship?: string | null
        }
        Update: {
          address?: string | null
          application_id?: string
          created_at?: string
          full_name?: string
          id?: string
          member_id?: string | null
          mobile?: string | null
          relationship?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loan_guarantors_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "loan_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_guarantors_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_products: {
        Row: {
          code: string
          created_at: string
          id: string
          interest_method: string
          interest_rate: number
          is_active: boolean
          max_amount: number | null
          max_tenure_months: number | null
          name: string
          society_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          interest_method?: string
          interest_rate?: number
          is_active?: boolean
          max_amount?: number | null
          max_tenure_months?: number | null
          name: string
          society_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          interest_method?: string
          interest_rate?: number
          is_active?: boolean
          max_amount?: number | null
          max_tenure_months?: number | null
          name?: string
          society_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_products_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_repayments: {
        Row: {
          amount: number
          application_id: string
          created_at: string
          created_by: string | null
          id: string
          interest_component: number
          is_reversed: boolean
          journal_entry_id: string | null
          member_id: string
          narration: string | null
          payment_mode: string
          penalty_component: number
          principal_component: number
          receipt_number: string
          reversal_of: string | null
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          schedule_id: string | null
          society_id: string
          txn_date: string
          txn_number: string
        }
        Insert: {
          amount: number
          application_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          interest_component?: number
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id: string
          narration?: string | null
          payment_mode?: string
          penalty_component?: number
          principal_component?: number
          receipt_number: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          schedule_id?: string | null
          society_id: string
          txn_date?: string
          txn_number: string
        }
        Update: {
          amount?: number
          application_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          interest_component?: number
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id?: string
          narration?: string | null
          payment_mode?: string
          penalty_component?: number
          principal_component?: number
          receipt_number?: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          schedule_id?: string | null
          society_id?: string
          txn_date?: string
          txn_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_repayments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "loan_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "loan_repayments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "loan_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_schedules: {
        Row: {
          application_id: string
          created_at: string
          due_date: string
          id: string
          installment_no: number
          interest: number
          outstanding: number
          paid_amount: number
          principal: number
          status: string
          total_due: number
        }
        Insert: {
          application_id: string
          created_at?: string
          due_date: string
          id?: string
          installment_no: number
          interest: number
          outstanding: number
          paid_amount?: number
          principal: number
          status?: string
          total_due: number
        }
        Update: {
          application_id?: string
          created_at?: string
          due_date?: string
          id?: string
          installment_no?: number
          interest?: number
          outstanding?: number
          paid_amount?: number
          principal?: number
          status?: string
          total_due?: number
        }
        Relationships: [
          {
            foreignKeyName: "loan_schedules_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "loan_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      member_documents: {
        Row: {
          created_at: string
          doc_type: string
          file_name: string | null
          file_path: string
          id: string
          member_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          doc_type: string
          file_name?: string | null
          file_path: string
          id?: string
          member_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          doc_type?: string
          file_name?: string | null
          file_path?: string
          id?: string
          member_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_documents_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      member_kyc: {
        Row: {
          aadhaar_number: string | null
          address_proof_url: string | null
          created_at: string
          id: string
          identity_proof_url: string | null
          kyc_status: string
          member_id: string
          other_id_number: string | null
          other_id_type: string | null
          pan_number: string | null
          remarks: string | null
          updated_at: string
          verified_at: string | null
          verified_by: string | null
          voter_id: string | null
        }
        Insert: {
          aadhaar_number?: string | null
          address_proof_url?: string | null
          created_at?: string
          id?: string
          identity_proof_url?: string | null
          kyc_status?: string
          member_id: string
          other_id_number?: string | null
          other_id_type?: string | null
          pan_number?: string | null
          remarks?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          voter_id?: string | null
        }
        Update: {
          aadhaar_number?: string | null
          address_proof_url?: string | null
          created_at?: string
          id?: string
          identity_proof_url?: string | null
          kyc_status?: string
          member_id?: string
          other_id_number?: string | null
          other_id_type?: string | null
          pan_number?: string | null
          remarks?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          voter_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_kyc_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      member_nominees: {
        Row: {
          address: string | null
          created_at: string
          date_of_birth: string | null
          full_name: string
          id: string
          member_id: string
          mobile: string | null
          relationship: string
          share_percent: number
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name: string
          id?: string
          member_id: string
          mobile?: string | null
          relationship: string
          share_percent?: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name?: string
          id?: string
          member_id?: string
          mobile?: string | null
          relationship?: string
          share_percent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_nominees_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address: string | null
          branch_id: string | null
          city: string | null
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          deleted_at: string | null
          district: string | null
          email: string | null
          full_name: string
          gender: string
          guardian_name: string | null
          id: string
          joined_date: string
          member_number: string
          mobile: string
          occupation: string | null
          photo_url: string | null
          pincode: string | null
          remarks: string | null
          society_id: string
          state: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          branch_id?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          district?: string | null
          email?: string | null
          full_name: string
          gender?: string
          guardian_name?: string | null
          id?: string
          joined_date?: string
          member_number: string
          mobile: string
          occupation?: string | null
          photo_url?: string | null
          pincode?: string | null
          remarks?: string | null
          society_id: string
          state?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          branch_id?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          district?: string | null
          email?: string | null
          full_name?: string
          gender?: string
          guardian_name?: string | null
          id?: string
          joined_date?: string
          member_number?: string
          mobile?: string
          occupation?: string | null
          photo_url?: string | null
          pincode?: string | null
          remarks?: string | null
          society_id?: string
          state?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      numbering_series: {
        Row: {
          created_at: string
          id: string
          label: string
          next_number: number
          padding: number
          prefix: string
          series_key: string
          society_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          next_number?: number
          padding?: number
          prefix?: string
          series_key: string
          society_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          next_number?: number
          padding?: number
          prefix?: string
          series_key?: string
          society_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "numbering_series_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          action: string
          created_at: string
          id: string
          module: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          module: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          module?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          branch_id: string | null
          created_at: string
          email: string | null
          failed_login_attempts: number
          full_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          locked_until: string | null
          phone: string | null
          society_id: string | null
          updated_at: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          failed_login_attempts?: number
          full_name?: string
          id: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          phone?: string | null
          society_id?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          email?: string | null
          failed_login_attempts?: number
          full_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          phone?: string | null
          society_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_code: string
        }
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_code: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_code_fkey"
            columns: ["role_code"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          is_system: boolean
          name: string
          sort_order: number
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          is_system?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          is_system?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      savings_accounts: {
        Row: {
          account_number: string
          balance: number
          created_at: string
          id: string
          interest_rate: number
          member_id: string
          opened_date: string
          status: string
          updated_at: string
        }
        Insert: {
          account_number: string
          balance?: number
          created_at?: string
          id?: string
          interest_rate?: number
          member_id: string
          opened_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          account_number?: string
          balance?: number
          created_at?: string
          id?: string
          interest_rate?: number
          member_id?: string
          opened_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_accounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      savings_transactions: {
        Row: {
          amount: number
          balance_after: number
          counterparty_account_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_reversed: boolean
          journal_entry_id: string | null
          member_id: string
          narration: string | null
          payment_mode: string
          receipt_number: string
          reversal_of: string | null
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          savings_account_id: string
          society_id: string
          txn_date: string
          txn_number: string
          txn_type: string
        }
        Insert: {
          amount: number
          balance_after: number
          counterparty_account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id: string
          narration?: string | null
          payment_mode?: string
          receipt_number: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          savings_account_id: string
          society_id: string
          txn_date?: string
          txn_number: string
          txn_type: string
        }
        Update: {
          amount?: number
          balance_after?: number
          counterparty_account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id?: string
          narration?: string | null
          payment_mode?: string
          receipt_number?: string
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          savings_account_id?: string
          society_id?: string
          txn_date?: string
          txn_number?: string
          txn_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_transactions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "savings_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_transactions_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_transactions_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "savings_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_transactions_savings_account_id_fkey"
            columns: ["savings_account_id"]
            isOneToOne: false
            referencedRelation: "savings_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_transactions_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      share_accounts: {
        Row: {
          account_number: string
          created_at: string
          id: string
          member_id: string
          opened_date: string
          share_value: number
          shares_count: number
          status: string
          total_amount: number
          updated_at: string
        }
        Insert: {
          account_number: string
          created_at?: string
          id?: string
          member_id: string
          opened_date?: string
          share_value?: number
          shares_count?: number
          status?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          account_number?: string
          created_at?: string
          id?: string
          member_id?: string
          opened_date?: string
          share_value?: number
          shares_count?: number
          status?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_accounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      share_certificates: {
        Row: {
          certificate_number: string
          created_at: string
          face_value: number
          id: string
          issued_date: string
          member_id: string
          share_account_id: string
          shares_count: number
          shares_from: number
          shares_to: number
          society_id: string
          status: string
          total_value: number
          transaction_id: string | null
        }
        Insert: {
          certificate_number: string
          created_at?: string
          face_value: number
          id?: string
          issued_date?: string
          member_id: string
          share_account_id: string
          shares_count: number
          shares_from: number
          shares_to: number
          society_id: string
          status?: string
          total_value: number
          transaction_id?: string | null
        }
        Update: {
          certificate_number?: string
          created_at?: string
          face_value?: number
          id?: string
          issued_date?: string
          member_id?: string
          share_account_id?: string
          shares_count?: number
          shares_from?: number
          shares_to?: number
          society_id?: string
          status?: string
          total_value?: number
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_certificates_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_certificates_share_account_id_fkey"
            columns: ["share_account_id"]
            isOneToOne: false
            referencedRelation: "share_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_certificates_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_certificates_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "share_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      share_transactions: {
        Row: {
          amount: number
          balance_shares: number
          counterparty_member_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_reversed: boolean
          journal_entry_id: string | null
          member_id: string
          payment_mode: string
          receipt_number: string | null
          remarks: string | null
          reversal_of: string | null
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          share_account_id: string
          share_value: number
          shares_count: number
          society_id: string
          txn_date: string
          txn_number: string
          txn_type: string
        }
        Insert: {
          amount: number
          balance_shares?: number
          counterparty_member_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id: string
          payment_mode?: string
          receipt_number?: string | null
          remarks?: string | null
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          share_account_id: string
          share_value: number
          shares_count: number
          society_id: string
          txn_date?: string
          txn_number: string
          txn_type: string
        }
        Update: {
          amount?: number
          balance_shares?: number
          counterparty_member_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversed?: boolean
          journal_entry_id?: string | null
          member_id?: string
          payment_mode?: string
          receipt_number?: string | null
          remarks?: string | null
          reversal_of?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          share_account_id?: string
          share_value?: number
          shares_count?: number
          society_id?: string
          txn_date?: string
          txn_number?: string
          txn_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_transactions_counterparty_member_id_fkey"
            columns: ["counterparty_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_transactions_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_transactions_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "share_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_transactions_share_account_id_fkey"
            columns: ["share_account_id"]
            isOneToOne: false
            referencedRelation: "share_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_transactions_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      societies: {
        Row: {
          address: string | null
          city: string | null
          contact_number: string | null
          created_at: string
          district: string | null
          email: string | null
          financial_year_end: string | null
          financial_year_start: string | null
          gstin: string | null
          holidays: Json
          id: string
          interest_config: Json
          is_active: boolean
          logo_url: string | null
          name: string
          pan: string | null
          pincode: string | null
          registration_date: string | null
          registration_number: string | null
          state: string | null
          updated_at: string
          working_days: string[]
        }
        Insert: {
          address?: string | null
          city?: string | null
          contact_number?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          financial_year_end?: string | null
          financial_year_start?: string | null
          gstin?: string | null
          holidays?: Json
          id?: string
          interest_config?: Json
          is_active?: boolean
          logo_url?: string | null
          name: string
          pan?: string | null
          pincode?: string | null
          registration_date?: string | null
          registration_number?: string | null
          state?: string | null
          updated_at?: string
          working_days?: string[]
        }
        Update: {
          address?: string | null
          city?: string | null
          contact_number?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          financial_year_end?: string | null
          financial_year_start?: string | null
          gstin?: string | null
          holidays?: Json
          id?: string
          interest_config?: Json
          is_active?: boolean
          logo_url?: string | null
          name?: string
          pan?: string | null
          pincode?: string | null
          registration_date?: string | null
          registration_number?: string | null
          state?: string | null
          updated_at?: string
          working_days?: string[]
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: Json
          society_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: Json
          society_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: Json
          society_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role_code: string
          society_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role_code: string
          society_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role_code?: string
          society_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_code_fkey"
            columns: ["role_code"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_roles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cash_or_bank_code: { Args: { _mode: string }; Returns: string }
      collection_expected_totals: {
        Args: { _date: string; _society_id: string }
        Returns: Json
      }
      create_loan_application: { Args: { _payload: Json }; Returns: Json }
      create_member: { Args: { _payload: Json }; Returns: Json }
      decide_loan_application: { Args: { _payload: Json }; Returns: Json }
      deposit_liability_code: { Args: { _type: string }; Returns: string }
      has_permission: {
        Args: { _action: string; _module: string; _user_id: string }
        Returns: boolean
      }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      next_series_number: {
        Args: { _series_key: string; _society_id: string }
        Returns: string
      }
      open_deposit_account: { Args: { _payload: Json }; Returns: Json }
      open_savings_account: { Args: { _payload: Json }; Returns: Json }
      post_deposit_transaction: { Args: { _payload: Json }; Returns: Json }
      post_journal: {
        Args: {
          _entry_date: string
          _lines: Json
          _module: string
          _narration: string
          _reference_id: string
          _society_id: string
        }
        Returns: string
      }
      post_savings_transaction: { Args: { _payload: Json }; Returns: Json }
      record_loan_repayment: { Args: { _payload: Json }; Returns: Json }
      record_share_transaction: { Args: { _payload: Json }; Returns: Json }
      reverse_deposit_transaction: { Args: { _payload: Json }; Returns: Json }
      reverse_journal: {
        Args: { _entry_date: string; _entry_id: string; _narration: string }
        Returns: string
      }
      reverse_savings_transaction: { Args: { _payload: Json }; Returns: Json }
      reverse_share_transaction: { Args: { _payload: Json }; Returns: Json }
      save_collection_reconciliation: {
        Args: { _payload: Json }
        Returns: Json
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
