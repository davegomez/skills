import CheckoutDomain
import SwiftUI

struct CheckoutDiscountView: View {
    @Bindable var model: CheckoutModel
    @FocusState private var focusedField: Field?
    @State private var showingAddress = false
    @State private var showingConfirmation = false
    @State private var selectedSection: SectionID = .items

    enum Field: Hashable { case code, note }
    enum SectionID: Hashable { case items, delivery }

    private var quote: Quote {
        let subtotal = model.cart.items.reduce(Decimal.zero) { $0 + $1.unitPrice * Decimal($1.quantity) }
        let discount = subtotal >= 100 && model.code == "SAVE10" ? subtotal * Decimal(string: "0.10")! : 0
        let shipping: Decimal = subtotal - discount >= 75 ? 0 : 6
        return Quote(total: subtotal - discount + shipping)
    }

    var body: some View {
        Form {
            Picker("Section", selection: $selectedSection) {
                Text("Items").tag(SectionID.items)
                Text("Delivery").tag(SectionID.delivery)
            }
            if selectedSection == .items {
                Section("Order") {
                    ForEach(model.cart.items) { item in
                        HStack {
                            Text(item.name)
                            Spacer()
                            Text(item.displayPrice)
                        }
                    }
                    LabeledContent("Total", value: quote.total.formatted(.currency(code: model.currency)))
                }
                Section("Promotion") {
                    TextField("Code", text: $model.code)
                        .focused($focusedField, equals: .code)
                    Button("Apply") { Task { await model.applyPromotion() } }
                        .disabled(model.code.isEmpty || model.isSaving)
                    if let message = model.promotionMessage {
                        Text(message)
                    }
                }
            } else {
                Section("Delivery") {
                    Button("Change address") { showingAddress = true }
                    TextField("Note", text: $model.note, axis: .vertical)
                        .focused($focusedField, equals: .note)
                }
            }
            if let error = model.errorMessage {
                Section { Text(error) }
            }
            Button("Place order") {
                focusedField = nil
                showingConfirmation = true
            }
            .disabled(model.isSaving)
        }
        .navigationTitle(Text("Checkout"))
        .sheet(isPresented: $showingAddress) {
            AddressPicker(selection: $model.address)
        }
        .confirmationDialog("Place this order?", isPresented: $showingConfirmation) {
            Button("Place order") { Task { await model.submit() } }
        }
        .overlay {
            if model.isSaving { ProgressView("Saving") }
        }
    }
}
